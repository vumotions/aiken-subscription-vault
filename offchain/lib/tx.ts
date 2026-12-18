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

import { koiosBase, newTxBuilder, newTxBuilderNoEval } from "./provider";
import {
  POLICY_ID,
  PLUTUS_SCRIPT,
  VAULT_ADDRESS,
  REWARD_ADDRESS,
} from "./blueprint";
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
  NETWORK_ID,
  feeFor,
  refAssetName,
  userAssetName,
} from "./constants";

const SCRIPT_CBOR = PLUTUS_SCRIPT.code;

const lovelace = (n: number): Asset => ({
  unit: "lovelace",
  quantity: Math.round(n).toString(),
});

/** Full asset unit (policyId ++ assetNameHex) of the member NFTs. */
const refUnit = (body: string): string => POLICY_ID + refAssetName(body);
const userUnit = (body: string): string => POLICY_ID + userAssetName(body);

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

async function nowAligned(): Promise<{ ms: number; slot: number }> {
  const res = await fetch(`${koiosBase()}/tip`);
  const [tip] = (await res.json()) as [{ abs_slot: number }];
  const slot = tip.abs_slot - TIP_SAFETY_SLOTS;
  const ms = slotToBeginUnixTime(slot, SLOT_CONFIG_NETWORK.preprod);
  return { ms, slot };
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
    tokenBodyHex: string;
    providerAddress: string;
    depositLovelace?: number;
  },
): Promise<string> {
  const { memberNumber, tokenBodyHex, providerAddress } = params;
  const depositLovelace = params.depositLovelace ?? BASE_FEE_LOVELACE;

  const changeAddress = await changeAddressOf(wallet);
  const subscriberVkh = deserializeAddress(changeAddress).pubKeyHash;
  const providerVkh = deserializeAddress(providerAddress).pubKeyHash;
  const utxos = await getParsedUtxos(wallet);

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
    // Mint Reference (100) + User (222) pair under the vault policy.
    .mintPlutusScriptV3()
    .mint("1", POLICY_ID, refAssetName(tokenBodyHex))
    .mintingScript(SCRIPT_CBOR)
    .mintRedeemerValue(rSubscribe())
    .mintPlutusScriptV3()
    .mint("1", POLICY_ID, userAssetName(tokenBodyHex))
    .mintingScript(SCRIPT_CBOR)
    .mintRedeemerValue(rSubscribe())
    // Vault output: deposit + Reference NFT + inline datum (paid_cycles = 1).
    .txOut(VAULT_ADDRESS, [
      lovelace(depositLovelace),
      { unit: refUnit(tokenBodyHex), quantity: "1" },
    ])
    .txOutInlineDatumValue(vaultDatum(datum))
    // First cycle paid to the provider up front.
    .txOut(providerAddress, [lovelace(BASE_FEE_LOVELACE)])
    // User NFT to the subscriber.
    .txOut(changeAddress, [{ unit: userUnit(tokenBodyHex), quantity: "1" }])
    .invalidBefore(slot)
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
    .txInScript(SCRIPT_CBOR)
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

  const { ms: nowMs, slot } = await nowAligned();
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
    .txInScript(SCRIPT_CBOR)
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
    .txInScript(SCRIPT_CBOR)
    .txInInlineDatumPresent()
    .txInRedeemerValue(rCancel())
    // Burn the Reference + User pair.
    .mintPlutusScriptV3()
    .mint("-1", POLICY_ID, refAssetName(vault.tokenBody))
    .mintingScript(SCRIPT_CBOR)
    .mintRedeemerValue(rBurnPair())
    .mintPlutusScriptV3()
    .mint("-1", POLICY_ID, userAssetName(vault.tokenBody))
    .mintingScript(SCRIPT_CBOR)
    .mintRedeemerValue(rBurnPair())
    .requiredSignerHash(vault.subscriber)
    // Remaining ADA refunds to the canceller via change.
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}

// --- Batch Collect (Withdraw-Zero) -----------------------------------------

// Budgets for Batch Collect's redeemers, sized with headroom over what the
// confirmed 3-vault batch actually used on Preprod (spend ≈ 60k mem / 25M
// steps each, withdraw ≈ 870k mem / 306M steps).
const BATCH_SPEND_UNITS = { mem: 1_000_000, steps: 400_000_000 };
const BATCH_WITHDRAW_UNITS = { mem: 1_500_000, steps: 600_000_000 };

export async function batchCollect(
  wallet: VaultWallet,
  vaultUtxos: UTxO[],
): Promise<string> {
  if (vaultUtxos.length === 0) throw new Error("batchCollect: no vaults");

  const changeAddress = await changeAddressOf(wallet);
  const utxos = await getParsedUtxos(wallet);
  const { ms: nowMs, slot } = await nowAligned();

  const tx = newTxBuilderNoEval();

  // Spend every vault with the batch redeemer; the withdraw validator checks all.
  let totalFee = 0;
  let providerVkh = "";
  for (const u of vaultUtxos) {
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
      .txInScript(SCRIPT_CBOR)
      .txInInlineDatumPresent()
      .txInRedeemerValue(rChargeViaBatch(), "Mesh", BATCH_SPEND_UNITS)
      .txOut(VAULT_ADDRESS, [
        lovelace(lovelaceOf(u) - fee),
        { unit: refUnit(vault.tokenBody), quantity: "1" },
      ])
      .txOutInlineDatumValue(vaultDatum(next));
  }

  tx
    // The withdraw-zero that runs the central validation once.
    .withdrawalPlutusScriptV3()
    .withdrawal(REWARD_ADDRESS, "0")
    .withdrawalScript(SCRIPT_CBOR)
    .withdrawalRedeemerValue(rCollect(), "Mesh", BATCH_WITHDRAW_UNITS)
    // Total fees to the provider.
    .txOut(enterpriseAddress(providerVkh), [lovelace(totalFee)])
    .requiredSignerHash(providerVkh)
    .invalidBefore(slot)
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  return signSubmit(wallet, await tx.complete());
}
