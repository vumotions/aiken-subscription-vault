// Off-chain transaction builders for the subscription vault (MeshJS v2).
//
// Each builder constructs, the caller's wallet signs, and we submit — returning
// the tx hash. Datum/redeemer shapes come from lib/datum.ts; addresses + script
// from lib/blueprint.ts. Times: the vault datum stores POSIX ms; the tx validity
// lower bound is the enclosing Preprod slot of "now".
//
// Assumptions (safe to tune against live Preprod later):
//  - `providerAddress` is the provider's bech32 address; its payment key hash is
//    the `provider` field the validator checks. For charges we rebuild that
//    address from the datum's provider vkh as an enterprise address.
//  - subscribe locks `depositLovelace` in the vault (default 10₳) alongside the
//    reference NFT, and pays the first cycle (10₳) to the provider up front.

import { blake2b } from "@meshsdk/core-cst";
import {
  type Asset,
  type UTxO,
  SLOT_CONFIG_NETWORK,
  deserializeAddress,
  pubKeyAddress,
  serializeAddressObj,
  slotToBeginUnixTime,
} from "@meshsdk/core";

// Structural subset of MeshJS's wallet surface these builders actually call —
// both `BrowserWallet` (core, used by the CLI's `MeshWallet`) and
// `useWallet()`'s `MeshCardanoBrowserWallet` (react) satisfy it.
//
// `getUtxos()` is intentionally NOT relied on directly: on
// `MeshCardanoBrowserWallet` it is the raw CIP-30 method and resolves to
// CBOR-hex strings, not parsed `UTxO` objects — `getUtxosMesh()` is that
// wallet's parsed equivalent. `MeshWallet` (the CLI) has no `getUtxosMesh`
// but its own `getUtxos()` already returns parsed `UTxO[]`. `getParsedUtxos`
// below picks whichever one actually gives parsed UTxOs.
export interface VaultWallet {
  getChangeAddress(): Promise<string>;
  getChangeAddressBech32?(): Promise<string>;
  getUtxos(): Promise<UTxO[] | string[]>;
  getUtxosMesh?(): Promise<UTxO[]>;
  signTx(unsignedTx: string, partialSign?: boolean): Promise<string>;
  signTxReturnFullTx?(unsignedTx: string, partialSign?: boolean): Promise<string>;
  submitTx(signedTx: string): Promise<string>;
}

// Same split for the other two raw CIP-30 methods on the browser wallet:
// `getChangeAddress()` is CBOR hex (not bech32) and `signTx()` returns only a
// witness set (not a signed tx). The browser wallet exposes `…Bech32` /
// `…ReturnFullTx` variants; the CLI's MeshWallet already returns bech32 and a
// full signed tx from the plain methods.

async function getParsedUtxos(wallet: VaultWallet): Promise<UTxO[]> {
  if (wallet.getUtxosMesh) return wallet.getUtxosMesh();
  return (await wallet.getUtxos()) as UTxO[];
}

/** The wallet's change address as bech32, whichever wallet class it is. */
export async function changeAddressOf(wallet: VaultWallet): Promise<string> {
  if (wallet.getChangeAddressBech32) return wallet.getChangeAddressBech32();
  return wallet.getChangeAddress();
}

async function signFull(wallet: VaultWallet, unsignedTx: string): Promise<string> {
  if (wallet.signTxReturnFullTx) return wallet.signTxReturnFullTx(unsignedTx, true);
  return wallet.signTx(unsignedTx, true);
}

import { getProvider, koiosBase, newTxBuilder } from "./provider";
import { REF_SCRIPTS } from "./script-ids";
import { POLICY_ID, VAULT_ADDRESS, REWARD_ADDRESS } from "./blueprint";
import {
  vaultDatum,
  parseVaultDatum,
  rTopUp,
  rCharge,
  rChargeViaBatch,
  rCancel,
  rSubscribe,
  rBurnPair,
  rCollect,
  type VaultDatum,
} from "./datum";
import {
  BASE_FEE_LOVELACE,
  CYCLE_INTERVAL_MS,
  MIN_TOPUP_LOVELACE,
  NETWORK_ID,
  feeFor,
  refAssetName,
  userAssetName,
} from "./constants";

// Every script witness points at a published reference script (see
// `pnpm vault deploy-refs`) instead of carrying the bytecode. The ledger then
// charges 15 lovelace per referenced script byte instead of 44 per tx byte,
// and the tx shrinks by the whole script: the largest fee cut of all. Spends
// reference only the vault script; mints and the batch withdrawal reference
// only member_nft, so TopUp and Charge never pay for the policy's bytes.
const VAULT_REF = REF_SCRIPTS.vault;
const MEMBER_REF = REF_SCRIPTS.member;

const lovelace = (n: number): Asset => ({
  unit: "lovelace",
  quantity: Math.round(n).toString(),
});

/** Full asset unit (policyId ++ assetNameHex) of the member NFTs. */
const refUnit = (body: string): string => POLICY_ID + refAssetName(body);

/** Lovelace held by a UTxO. */
function lovelaceOf(utxo: UTxO): number {
  const a = utxo.output.amount.find((x) => x.unit === "lovelace");
  return a ? Number(a.quantity) : 0;
}

/** Enterprise bech32 address for a payment key hash (to pay the provider). */
function enterpriseAddress(vkh: string): string {
  return serializeAddressObj(pubKeyAddress(vkh), NETWORK_ID);
}

/**
 * "Now", pinned to the chain's own tip rather than the local clock.
 *
 * Two independent reasons this can't be `Date.now()`:
 *  1. The validator's own `now` comes from the tx's validity-range lower
 *     bound, which the ledger stores as a slot — so it is always
 *     slot-rounded. The Aiken checks compare `next_charge` to that value with
 *     exact equality, so the datum we write must use the SAME rounded
 *     instant, not a raw millisecond timestamp.
 *  2. A local-clock-derived slot can race ahead of what the submitting node
 *     has actually synced to (`OutsideValidityIntervalUTxO` — confirmed live
 *     on Preprod: a wall-clock slot landed ~98 slots past the node's tip and
 *     every submission was rejected outright, zero tolerance). Reading the
 *     real tip from Koios and stepping back a small safety margin removes
 *     that race entirely.
 */
const TIP_SAFETY_SLOTS = 20; // ~20s behind the reported tip

// Upper validity bound, in slots after the lower one. The validators accept
// a range of at most 5 minutes (so "now" cannot be backdated); 4 leaves room.
const VALIDITY_SLOTS = 240;

const notDueYet = "Not due yet on-chain — try again in a minute.";

// The chain's clock (its latest block) trails the wall clock by 20 s on
// average and sometimes by a minute or more. A vault due by the local clock
// is waited for, up to this long, instead of failing the click.
const MAX_CHAIN_WAIT_MS = 150_000;

/** Token body for a seed input: the first 16 bytes of blake2b-256 over the
 *  output index byte followed by the tx id (mirrors types.ak token_body_of). */
function tokenBodyOf(txHash: string, outputIndex: number): string {
  const msg = outputIndex.toString(16).padStart(2, "0") + txHash;
  return String(blake2b.hash(msg as Parameters<typeof blake2b.hash>[0], 32)).slice(0, 32);
}

/** A wallet UTxO to seed the token body: pure ADA (so it adds no asset bytes)
 *  and an output index that fits the one byte the derivation uses. */
function pickSeed(utxos: UTxO[]): UTxO {
  const ok = utxos.filter((u) => u.input.outputIndex < 256);
  const pure = ok.filter((u) => u.output.amount.length === 1);
  const seed = (pure.length ? pure : ok).sort((a, b) => lovelaceOf(b) - lovelaceOf(a))[0];
  if (!seed) throw new Error("subscribe: the wallet has no spendable UTxO");
  return seed;
}

async function nowAligned(): Promise<{ ms: number; slot: number }> {
  const res = await fetch(`${koiosBase()}/tip`);
  const [tip] = (await res.json()) as [{ abs_slot: number }];
  const slot = tip.abs_slot - TIP_SAFETY_SLOTS;
  const ms = slotToBeginUnixTime(slot, SLOT_CONFIG_NETWORK.preprod);
  return { ms, slot };
}

/** `nowAligned`, once the chain's "now" has reached `dueMs`. Waits for new
 *  blocks while the gap is one the chain closes on its own; past that, the
 *  vault simply isn't due yet. */
async function nowAlignedAtLeast(dueMs: number): Promise<{ ms: number; slot: number }> {
  const giveUp = Date.now() + MAX_CHAIN_WAIT_MS;
  for (;;) {
    const now = await nowAligned();
    if (now.ms >= dueMs) return now;
    if (Date.now() >= giveUp || dueMs > Date.now() + 5_000) throw new Error(notDueYet);
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

async function signSubmit(
  wallet: VaultWallet,
  unsignedTx: string,
): Promise<string> {
  const signed = await signFull(wallet, unsignedTx);
  return wallet.submitTx(signed);
}

// --- Subscribe -------------------------------------------------------------

export async function subscribe(
  wallet: VaultWallet,
  params: {
    memberNumber: number;
    providerAddress: string;
    depositLovelace?: number;
  },
): Promise<string> {
  const { memberNumber, providerAddress } = params;
  const depositLovelace = params.depositLovelace ?? BASE_FEE_LOVELACE;

  const changeAddress = await changeAddressOf(wallet);
  const subscriberVkh = deserializeAddress(changeAddress).pubKeyHash;
  const providerVkh = deserializeAddress(providerAddress).pubKeyHash;
  const utxos = await getParsedUtxos(wallet);

  // The token body must derive from an input this tx spends (the policy
  // checks it), which makes every membership's NFT names unique on-chain.
  const seed = pickSeed(utxos);
  const tokenBodyHex = tokenBodyOf(seed.input.txHash, seed.input.outputIndex);

  const { ms: nowMs, slot } = await nowAligned();
  const datum: VaultDatum = {
    provider: providerVkh,
    subscriber: subscriberVkh,
    policy: POLICY_ID,
    tokenBody: tokenBodyHex,
    memberNumber,
    paidCycles: 1,
    nextCharge: nowMs + CYCLE_INTERVAL_MS,
  };

  const tx = newTxBuilder();
  tx
    .txIn(seed.input.txHash, seed.input.outputIndex, seed.output.amount, seed.output.address)
    // Mint Reference (100) + User (222) pair under the vault policy.
    .mintPlutusScriptV3()
    .mint("1", POLICY_ID, refAssetName(tokenBodyHex))
    .mintTxInReference(MEMBER_REF.txHash, MEMBER_REF.outputIndex)
    .mintRedeemerValue(rSubscribe(seed.input.txHash, seed.input.outputIndex))
    .mintPlutusScriptV3()
    .mint("1", POLICY_ID, userAssetName(tokenBodyHex))
    .mintTxInReference(MEMBER_REF.txHash, MEMBER_REF.outputIndex)
    .mintRedeemerValue(rSubscribe(seed.input.txHash, seed.input.outputIndex))
    // Vault output: deposit + Reference NFT + inline datum (paid_cycles = 1).
    .txOut(VAULT_ADDRESS, [
      lovelace(depositLovelace),
      { unit: refUnit(tokenBodyHex), quantity: "1" },
    ])
    .txOutInlineDatumValue(vaultDatum(datum))
    // First cycle paid to the provider up front.
    .txOut(providerAddress, [lovelace(BASE_FEE_LOVELACE)])
    // The policy requires the subscriber named in the datum to sign.
    .requiredSignerHash(subscriberVkh)
    .invalidBefore(slot)
    .invalidHereafter(slot + VALIDITY_SLOTS)
    // The User NFT is not given an output of its own: as minted value nobody
    // else claims, it lands in the subscriber's change output. One output
    // fewer saves its bytes in the fee and the min-ADA it would have locked.
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}

// --- TopUp -----------------------------------------------------------------

export async function topUp(
  wallet: VaultWallet,
  vaultUtxo: UTxO,
  addLovelace: number,
): Promise<string> {
  if (addLovelace < MIN_TOPUP_LOVELACE) throw new Error("top-up: at least 1 ADA");
  const vault = parseVaultDatum(vaultUtxo.output.plutusData!);
  const changeAddress = await changeAddressOf(wallet);
  const utxos = await getParsedUtxos(wallet);

  const tx = newTxBuilder();
  tx
    .spendingPlutusScriptV3()
    .txIn(
      vaultUtxo.input.txHash,
      vaultUtxo.input.outputIndex,
      vaultUtxo.output.amount,
      vaultUtxo.output.address,
    )
    .spendingTxInReference(VAULT_REF.txHash, VAULT_REF.outputIndex)
    .txInInlineDatumPresent()
    .txInRedeemerValue(rTopUp())
    // Continuing output: same datum + Reference NFT, value grown.
    .txOut(VAULT_ADDRESS, [
      lovelace(lovelaceOf(vaultUtxo) + addLovelace),
      { unit: refUnit(vault.tokenBody), quantity: "1" },
    ])
    .txOutInlineDatumValue(vaultDatum(vault))
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}

// --- Charge (single) -------------------------------------------------------

export async function charge(
  wallet: VaultWallet,
  vaultUtxo: UTxO,
): Promise<string> {
  const vault = parseVaultDatum(vaultUtxo.output.plutusData!);
  const changeAddress = await changeAddressOf(wallet);
  const utxos = await getParsedUtxos(wallet);

  const { ms: nowMs, slot } = await nowAlignedAtLeast(vault.nextCharge);
  const newCycles = vault.paidCycles + 1;
  const fee = feeFor(newCycles);
  const next: VaultDatum = {
    ...vault,
    paidCycles: newCycles,
    nextCharge: nowMs + CYCLE_INTERVAL_MS,
  };

  const tx = newTxBuilder();
  tx
    .spendingPlutusScriptV3()
    .txIn(
      vaultUtxo.input.txHash,
      vaultUtxo.input.outputIndex,
      vaultUtxo.output.amount,
      vaultUtxo.output.address,
    )
    .spendingTxInReference(VAULT_REF.txHash, VAULT_REF.outputIndex)
    .txInInlineDatumPresent()
    .txInRedeemerValue(rCharge())
    // Continuing vault: cycle bumped, fee removed, Reference NFT kept.
    .txOut(VAULT_ADDRESS, [
      lovelace(lovelaceOf(vaultUtxo) - fee),
      { unit: refUnit(vault.tokenBody), quantity: "1" },
    ])
    .txOutInlineDatumValue(vaultDatum(next))
    // Fee to the provider.
    .txOut(enterpriseAddress(vault.provider), [lovelace(fee)])
    .requiredSignerHash(vault.provider)
    .invalidBefore(slot)
    .invalidHereafter(slot + VALIDITY_SLOTS)
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}

// --- Cancel ----------------------------------------------------------------

export async function cancel(
  wallet: VaultWallet,
  vaultUtxo: UTxO,
): Promise<string> {
  const vault = parseVaultDatum(vaultUtxo.output.plutusData!);
  const changeAddress = await changeAddressOf(wallet);
  const utxos = await getParsedUtxos(wallet);

  const tx = newTxBuilder();
  tx
    .spendingPlutusScriptV3()
    .txIn(
      vaultUtxo.input.txHash,
      vaultUtxo.input.outputIndex,
      vaultUtxo.output.amount,
      vaultUtxo.output.address,
    )
    .spendingTxInReference(VAULT_REF.txHash, VAULT_REF.outputIndex)
    .txInInlineDatumPresent()
    .txInRedeemerValue(rCancel())
    // Burn the Reference + User pair.
    .mintPlutusScriptV3()
    .mint("-1", POLICY_ID, refAssetName(vault.tokenBody))
    .mintTxInReference(MEMBER_REF.txHash, MEMBER_REF.outputIndex)
    .mintRedeemerValue(rBurnPair(vault.tokenBody))
    .mintPlutusScriptV3()
    .mint("-1", POLICY_ID, userAssetName(vault.tokenBody))
    .mintTxInReference(MEMBER_REF.txHash, MEMBER_REF.outputIndex)
    .mintRedeemerValue(rBurnPair(vault.tokenBody))
    .requiredSignerHash(vault.subscriber)
    // Remaining ADA refunds to the canceller via change.
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}

// --- Batch Collect (Withdraw-Zero) -----------------------------------------

/** Ledger order of inputs: by tx hash, then output index. Hex of equal
 *  length compares like the bytes it encodes. */
function byOutputRef(a: UTxO, b: UTxO): number {
  if (a.input.txHash !== b.input.txHash) return a.input.txHash < b.input.txHash ? -1 : 1;
  return a.input.outputIndex - b.input.outputIndex;
}

export async function batchCollect(
  wallet: VaultWallet,
  vaultUtxos: UTxO[],
): Promise<string> {
  if (vaultUtxos.length === 0) throw new Error("batchCollect: no vaults");

  const changeAddress = await changeAddressOf(wallet);
  const utxos = await getParsedUtxos(wallet);
  // The contract bills from the tx's lower bound, which trails the wall
  // clock: wait until every vault picked by the caller is due on-chain (any
  // not due by the local clock either are left for a later batch).
  vaultUtxos = vaultUtxos.filter((u) => parseVaultDatum(u.output.plutusData!).nextCharge <= Date.now());
  if (vaultUtxos.length === 0) throw new Error(notDueYet);
  const latestDue = Math.max(...vaultUtxos.map((u) => parseVaultDatum(u.output.plutusData!).nextCharge));
  const { ms: nowMs, slot } = await nowAlignedAtLeast(latestDue);

  // A reward withdrawal must take the account's whole balance. It is zero
  // unless someone sends a refund there, which would otherwise block every
  // batch; whatever sits there goes to the provider with the fees.
  const rewards = await getProvider()
    .fetchAccountInfo(REWARD_ADDRESS)
    .then((a) => a.rewards || "0")
    .catch(() => "0");

  const tx = newTxBuilder();

  // Spend every vault with the batch redeemer; the withdraw validator checks
  // all of them in one pass, pairing each vault input with the output at the
  // same position. So the continuing outputs go first, in ledger input order.
  let totalFee = 0;
  let providerVkh = "";
  for (const u of [...vaultUtxos].sort(byOutputRef)) {
    const vault = parseVaultDatum(u.output.plutusData!);
    providerVkh = vault.provider;
    const newCycles = vault.paidCycles + 1;
    const fee = feeFor(newCycles);
    totalFee += fee;
    const next: VaultDatum = {
      ...vault,
      paidCycles: newCycles,
      nextCharge: nowMs + CYCLE_INTERVAL_MS,
    };
    tx
      .spendingPlutusScriptV3()
      .txIn(u.input.txHash, u.input.outputIndex, u.output.amount, u.output.address)
      .spendingTxInReference(VAULT_REF.txHash, VAULT_REF.outputIndex)
      .txInInlineDatumPresent()
      .txInRedeemerValue(rChargeViaBatch())
      .txOut(VAULT_ADDRESS, [
        lovelace(lovelaceOf(u) - fee),
        { unit: refUnit(vault.tokenBody), quantity: "1" },
      ])
      .txOutInlineDatumValue(vaultDatum(next));
  }

  tx
    // The withdraw-zero that runs the central validation once.
    .withdrawalPlutusScriptV3()
    .withdrawal(REWARD_ADDRESS, rewards)
    .withdrawalTxInReference(MEMBER_REF.txHash, MEMBER_REF.outputIndex)
    .withdrawalRedeemerValue(rCollect())
    // Total fees to the provider, after every continuing vault output.
    .txOut(enterpriseAddress(providerVkh), [lovelace(totalFee)])
    .requiredSignerHash(providerVkh)
    .invalidBefore(slot)
    .invalidHereafter(slot + VALIDITY_SLOTS)
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}
