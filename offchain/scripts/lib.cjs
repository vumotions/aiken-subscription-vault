// Shared CLI harness for exercising the vault on live Preprod.
//
// Node's plain `require` can't load "@meshsdk/core" directly (its unused
// U5C/connectrpc dependency chain throws at require-time — the browser app
// avoids this via next.config.ts's turbopack alias, which plain Node doesn't
// apply), so every script here goes through the same pnpm-path resolution +
// stub used to prove out lib/tx.ts and lib/blueprint.ts before relying on
// them from the UI. Keep this file as the one place that knows those paths.

const Module = require("module");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@connectrpc/")) {
    return require.resolve(__dirname + "/../stubs/connectrpc.js");
  }
  return origResolve.call(this, request, ...rest);
};

const path = require("path");
const fs = require("fs");
const ROOT = path.join(__dirname, "..");
const PNPM = path.join(ROOT, "node_modules", ".pnpm");
const find = (prefix) => {
  const dirs = fs.readdirSync(PNPM).filter((d) => d.startsWith(prefix));
  if (!dirs.length) throw new Error("pnpm package not found: " + prefix);
  return path.join(PNPM, dirs[0], "node_modules");
};

const core = require(path.join(find("@meshsdk+core@2.0.1"), "@meshsdk/core"));
const cst = require(path.join(find("@meshsdk+core-cst@2.0.1"), "@meshsdk/core-cst"));
const { MeshWallet } = require(path.join(find("@meshsdk+wallet@2.0.1"), "@meshsdk/wallet"));
const { KoiosProvider } = require(path.join(find("@meshsdk+provider@1.9.2"), "@meshsdk/provider"));

const {
  MeshTxBuilder,
  deserializeAddress,
  pubKeyAddress,
  serializeAddressObj,
  mConStr,
  mConStr0,
  SLOT_CONFIG_NETWORK,
  slotToBeginUnixTime,
} = core;

// --- blueprint (mirrors lib/blueprint.ts) -----------------------------------

const blueprintJson = JSON.parse(fs.readFileSync(path.join(ROOT, "plutus.json"), "utf8"));
const COMPILED_CODE = blueprintJson.validators[0].compiledCode;
const PLUTUS_SCRIPT = { code: COMPILED_CODE, version: "V3" };

// MeshTxBuilder hashes an attached script as normalizePlutusScript(code,
// "DoubleCBOR") -> deserializePlutusScript -> toCbor -> toScriptRef().hash().
// The higher-level resolveScriptHash()/serializePlutusScript() helpers skip
// that normalization and silently compute a DIFFERENT hash for the same
// script — verified live against this exact builder (see git history).
const normalizedCode = cst.normalizePlutusScript(COMPILED_CODE, "DoubleCBOR");
const scriptCbor = cst.deserializePlutusScript(normalizedCode, "V3").toCbor().toString();
const SCRIPT_HASH = cst.toScriptRef({ code: scriptCbor, version: "V3" }).hash().toString();
const POLICY_ID = SCRIPT_HASH;
const NETWORK_ID = 0;
const VAULT_ADDRESS = cst
  .buildEnterpriseAddress(NETWORK_ID, SCRIPT_HASH, cst.CredentialType.ScriptHash)
  .toAddress()
  .toBech32();
const REWARD_ADDRESS = core.serializeRewardAddress(SCRIPT_HASH, true, NETWORK_ID);

// --- constants (mirrors lib/constants.ts) -----------------------------------

const CYCLE_INTERVAL_MS = 600_000;
const BASE_FEE_LOVELACE = 10_000_000;
const REF_LABEL = "000643b0";
const USER_LABEL = "000de140";
const refAssetName = (body) => REF_LABEL + body;
const userAssetName = (body) => USER_LABEL + body;
const tierOf = (paidCycles) => (paidCycles >= 6 ? "Gold" : paidCycles >= 3 ? "Silver" : "Bronze");
const feeFor = (paidCycles) => ({ Bronze: BASE_FEE_LOVELACE, Silver: 9_000_000, Gold: 8_000_000 }[tierOf(paidCycles)]);

// --- datum (mirrors lib/datum.ts) --------------------------------------------

const vaultDatum = (d) =>
  mConStr0([d.provider, d.subscriber, d.policy, d.tokenBody, d.memberNumber, d.paidCycles, d.nextCharge]);

/** Decode a vault datum from its inline-datum CBOR hex (what MeshJS's
 *  provider UTxOs hand back as `output.plutusData`) via core-cst's
 *  constructor/fields decoder. `int` fields come back as bigint-as-string. */
function parseVaultDatum(plutusDataCbor) {
  const d = cst.parseDatumCbor(plutusDataCbor);
  const f = d.fields;
  return {
    provider: f[0].bytes,
    subscriber: f[1].bytes,
    policy: f[2].bytes,
    tokenBody: f[3].bytes,
    memberNumber: Number(f[4].int),
    paidCycles: Number(f[5].int),
    nextCharge: Number(f[6].int),
  };
}

const rTopUp = () => mConStr0([]);
const rCharge = () => mConStr(1, []);
const rChargeViaBatch = () => mConStr(2, []);
const rCancel = () => mConStr(3, []);
const rSubscribe = () => mConStr0([]);
const rBurnPair = () => mConStr(1, []);
const rCollect = () => mConStr0([]);
const rPublish = () => mConStr0([]);

// --- chain helpers -----------------------------------------------------------

async function tip() {
  const res = await fetch("https://preprod.koios.rest/api/v1/tip");
  const [t] = await res.json();
  return t;
}

/** "Now", pinned to the chain's tip minus a safety margin — see lib/tx.ts for
 *  why this can't be the local clock (confirmed live: OutsideValidityIntervalUTxO). */
async function nowAligned() {
  const t = await tip();
  const slot = t.abs_slot - 20;
  const ms = slotToBeginUnixTime(slot, SLOT_CONFIG_NETWORK.preprod);
  return { ms, slot };
}

async function fetchVaultUtxos(provider, memberNumbers) {
  const utxos = await provider.fetchAddressUTxOs(VAULT_ADDRESS);
  return utxos.filter((u) => {
    const asset = u.output.amount.find((a) => a.unit.startsWith(POLICY_ID + REF_LABEL));
    return !!asset;
  });
}

function lovelaceOf(utxo) {
  const a = utxo.output.amount.find((x) => x.unit === "lovelace");
  return a ? Number(a.quantity) : 0;
}

function enterpriseAddress(vkh) {
  return serializeAddressObj(pubKeyAddress(vkh), NETWORK_ID);
}

function loadWallet(provider) {
  const mnemonic = fs.readFileSync("/tmp/vault-wallet-seed.txt", "utf8").trim().split(" ");
  return new MeshWallet({ networkId: 0, fetcher: provider, submitter: provider, key: { type: "mnemonic", words: mnemonic } });
}

function newBuilder(provider) {
  const tx = new MeshTxBuilder({ fetcher: provider, submitter: provider, evaluator: provider, verbose: false });
  tx.setNetwork("preprod");
  return tx;
}

/**
 * A builder with NO evaluator attached — for transactions where every
 * redeemer is given manual exUnits. MeshTxBuilder only ever calls its
 * evaluator when `this.evaluator` is set; without one it trusts the supplied
 * budgets outright (the node still re-validates real Plutus execution at
 * submission time regardless, so this changes nothing about on-chain safety).
 * Needed for Batch Collect: Koios's evaluator returned no execution units for
 * the withdrawal redeemer on this multi-script tx (REWARD redeemer 0),
 * confirmed live — likely a gap in Koios's Ogmios-evaluation proxy for the
 * withdraw-zero pattern specifically.
 */
function newBuilderNoEval(provider) {
  const tx = new MeshTxBuilder({ fetcher: provider, submitter: provider, verbose: false });
  tx.setNetwork("preprod");
  return tx;
}

async function signSubmit(wallet, unsignedTx) {
  const signed = await wallet.signTx(unsignedTx, true);
  return wallet.submitTx(signed);
}

/** Wait until an on-chain tx reaches >=1 confirmation (or times out). */
async function waitConfirmed(hash, { timeoutMs = 180_000, intervalMs = 8_000 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch("https://preprod.koios.rest/api/v1/tx_status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _tx_hashes: [hash] }),
    });
    const [status] = await res.json();
    if (status && status.num_confirmations != null) return status;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`timed out waiting for confirmation of ${hash}`);
}

function uniqueTokenBody(salt) {
  let h = (Date.now().toString(16) + salt.toString(16).padStart(2, "0"));
  if (h.length % 2) h = "0" + h;
  return h;
}

module.exports = {
  core,
  cst,
  MeshWallet,
  KoiosProvider,
  PLUTUS_SCRIPT,
  SCRIPT_HASH,
  POLICY_ID,
  VAULT_ADDRESS,
  REWARD_ADDRESS,
  NETWORK_ID,
  CYCLE_INTERVAL_MS,
  BASE_FEE_LOVELACE,
  refAssetName,
  userAssetName,
  tierOf,
  feeFor,
  vaultDatum,
  parseVaultDatum,
  rTopUp,
  rCharge,
  rChargeViaBatch,
  rCancel,
  rSubscribe,
  rBurnPair,
  rCollect,
  rPublish,
  tip,
  nowAligned,
  fetchVaultUtxos,
  lovelaceOf,
  enterpriseAddress,
  loadWallet,
  newBuilder,
  newBuilderNoEval,
  signSubmit,
  waitConfirmed,
  uniqueTokenBody,
};
