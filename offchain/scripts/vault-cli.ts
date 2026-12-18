// Command-line driver for the vault on live Preprod. Every transaction goes
// through the same lib/tx.ts builders the web app uses, so what runs here is
// exactly what users sign; each command prints the tx and the fee it paid.
//
//   pnpm vault deploy-refs                 one-time: publish both reference scripts
//   pnpm vault register-stake              one-time: register member_nft's stake credential
//   pnpm vault list
//   pnpm vault subscribe [count]
//   pnpm vault topup <member> <lovelace>
//   pnpm vault charge <member>
//   pnpm vault batch [max]                 Batch Collect every due vault (up to max)
//   pnpm vault cancel <member>
//
// Wallets: VAULT_PROVIDER_SEED and VAULT_SUBSCRIBER_SEED name files holding a
// mnemonic, either bare or on a "seed:" line. The provider wallet charges and
// pays for the one-time setup; the subscriber subscribes, tops up, cancels.

import * as fs from "node:fs";
import { MeshWallet, type UTxO } from "@meshsdk/core";
import { getProvider, koiosBase, newTxBuilder } from "../lib/provider";
import { MEMBER_SCRIPT, POLICY_ID, REWARD_ADDRESS, VAULT_ADDRESS, VAULT_SCRIPT } from "../lib/blueprint";
import { REF_SCRIPTS } from "../lib/script-ids";
import { parseVaultDatum, rPublish } from "../lib/datum";
import { CYCLE_INTERVAL_MS, feeFor } from "../lib/constants";
import { batchCollect, cancel, charge, subscribe, topUp } from "../lib/tx";

function mnemonic(envVar: string): string[] {
  const file = process.env[envVar];
  if (!file) throw new Error(`set ${envVar} to a file holding the wallet mnemonic`);
  const text = fs.readFileSync(file, "utf8");
  const line = text.split("\n").find((l) => l.startsWith("seed:"));
  return (line ? line.slice(5) : text).trim().split(/\s+/);
}

async function wallet(envVar: string): Promise<MeshWallet> {
  const p = getProvider();
  const w = new MeshWallet({ networkId: 0, fetcher: p, submitter: p, key: { type: "mnemonic", words: mnemonic(envVar) } });
  await w.init();
  return w;
}

/** Wait for the tx to land, then print its hash, fee and size. */
async function report(label: string, hash: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${koiosBase()}/tx_info`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ _tx_hashes: [hash] }),
    });
    const [tx] = (await res.json()) as { fee: string; tx_size: number }[];
    if (tx) {
      console.log(JSON.stringify({ action: label, hash, feeLovelace: Number(tx.fee), sizeBytes: tx.tx_size }));
      return;
    }
    await new Promise((r) => setTimeout(r, 6_000));
  }
  throw new Error(`${hash} not confirmed after 4 minutes`);
}

type Vault = { utxo: UTxO; member: number; paidCycles: number; nextCharge: number; lovelace: number };

async function vaults(): Promise<Vault[]> {
  const utxos = await getProvider().fetchAddressUTxOs(VAULT_ADDRESS);
  return utxos
    .filter((u) => u.output.plutusData && u.output.amount.some((a) => a.unit.startsWith(POLICY_ID)))
    .map((u) => {
      const d = parseVaultDatum(u.output.plutusData!);
      const lovelace = Number(u.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? 0);
      return { utxo: u, member: d.memberNumber, paidCycles: d.paidCycles, nextCharge: d.nextCharge, lovelace };
    });
}

async function vaultOf(member: number): Promise<Vault> {
  const v = (await vaults()).find((x) => x.member === member);
  if (!v) throw new Error(`no vault for member ${member}`);
  return v;
}

/** Due, and able to pay the next fee while keeping the 2 ADA vault minimum. */
const collectable = (v: Vault, now: number) =>
  v.nextCharge <= now && v.lovelace - feeFor(v.paidCycles + 1) >= 2_000_000;

async function main(): Promise<void> {
  const [cmd, a, b] = process.argv.slice(2);
  switch (cmd) {
    case "deploy-refs": {
      // Both outputs at the vault address with no datum: unspendable forever.
      const w = await wallet("VAULT_PROVIDER_SEED");
      const tx = newTxBuilder()
        .txOut(VAULT_ADDRESS, [])
        .txOutReferenceScript(VAULT_SCRIPT.code, "V3")
        .txOut(VAULT_ADDRESS, [])
        .txOutReferenceScript(MEMBER_SCRIPT.code, "V3")
        .changeAddress(await w.getChangeAddress())
        .selectUtxosFrom(await w.getUtxos());
      const hash = await w.submitTx(await w.signTx(await tx.complete(), true));
      await report("deploy-refs (vault #0, member #1)", hash);
      break;
    }
    case "register-stake": {
      const w = await wallet("VAULT_PROVIDER_SEED");
      const pp = await getProvider().fetchProtocolParameters();
      const tx = newTxBuilder()
        .registerStakeCertificate(REWARD_ADDRESS, Number(pp.keyDeposit ?? 2_000_000))
        .certificateTxInReference(REF_SCRIPTS.member.txHash, REF_SCRIPTS.member.outputIndex, undefined, undefined, "V3")
        .certificateRedeemerValue(rPublish())
        .changeAddress(await w.getChangeAddress())
        .selectUtxosFrom(await w.getUtxos());
      const hash = await w.submitTx(await w.signTx(await tx.complete(), true));
      await report("register-stake", hash);
      break;
    }
    case "list": {
      for (const v of await vaults()) {
        console.log(`#${v.member}  cycles ${v.paidCycles}  ${v.lovelace / 1e6} ADA  next ${new Date(v.nextCharge).toISOString()}`);
      }
      break;
    }
    case "subscribe": {
      const sub = await wallet("VAULT_SUBSCRIBER_SEED");
      const providerAddress = await (await wallet("VAULT_PROVIDER_SEED")).getChangeAddress();
      for (let i = 0; i < Number(a ?? 1); i++) {
        const member = 1000 + Math.floor(Math.random() * 9000);
        await report(`subscribe #${member}`, await subscribe(sub, { memberNumber: member, providerAddress }));
        // Let the indexer see the spent seed before the next one is picked.
        await new Promise((r) => setTimeout(r, 20_000));
      }
      break;
    }
    case "topup": {
      const v = await vaultOf(Number(a));
      await report(`topup #${v.member}`, await topUp(await wallet("VAULT_SUBSCRIBER_SEED"), v.utxo, Number(b ?? 5_000_000)));
      break;
    }
    case "charge": {
      const v = await vaultOf(Number(a));
      await report(`charge #${v.member}`, await charge(await wallet("VAULT_PROVIDER_SEED"), v.utxo));
      break;
    }
    case "batch": {
      const now = Date.now();
      const due = (await vaults()).filter((v) => collectable(v, now)).slice(0, Number(a ?? 50));
      if (!due.length) throw new Error(`nothing collectable (cycles are ${CYCLE_INTERVAL_MS / 60_000} min)`);
      await report(`batch x${due.length}`, await batchCollect(await wallet("VAULT_PROVIDER_SEED"), due.map((v) => v.utxo)));
      break;
    }
    case "cancel": {
      const v = await vaultOf(Number(a));
      await report(`cancel #${v.member}`, await cancel(await wallet("VAULT_SUBSCRIBER_SEED"), v.utxo));
      break;
    }
    default:
      throw new Error("usage: pnpm vault <deploy-refs|register-stake|list|subscribe|topup|charge|batch|cancel>");
  }
}

main().catch((e: unknown) => {
  console.error("ERR", e instanceof Error ? e.message : e);
  process.exit(1);
});
