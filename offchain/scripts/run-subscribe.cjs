// CLI runner: executes the real `subscribe` flow against Preprod using the
// test wallet generated for this submission, bypassing the Node-require issue
// with MeshJS's unused U5C/connectrpc dependency chain (see stubs/connectrpc.js).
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
const PNPM = path.join(__dirname, "..", "node_modules", ".pnpm");
const find = (prefix) => {
  const dirs = fs.readdirSync(PNPM).filter((d) => d.startsWith(prefix));
  if (!dirs.length) throw new Error("not found: " + prefix);
  return path.join(PNPM, dirs[0], "node_modules");
};

const { MeshWallet } = require(path.join(find("@meshsdk+wallet@2.0.1"), "@meshsdk/wallet"));
const { KoiosProvider } = require(path.join(find("@meshsdk+provider@1.9.2"), "@meshsdk/provider"));

// Rebuild the exact same tx-building logic as lib/tx.ts's subscribe(), since
// that file imports "@meshsdk/core" (the full broken-in-Node index). Logic is
// copied verbatim from lib/tx.ts / lib/datum.ts / lib/constants.ts — keep in
// sync if those change before the next live run.
const core = require(path.join(find("@meshsdk+core@2.0.1"), "@meshsdk/core"));
const {
  MeshTxBuilder,
  deserializeAddress,
  mConStr0,
  SLOT_CONFIG_NETWORK,
  resolveSlotNo,
  slotToBeginUnixTime,
} = core;
function find2(prefix) {
  return find(prefix);
}

const blueprint = require(path.join(__dirname, "..", ".build-blueprint.cjs"));

async function main() {
  const provider = new KoiosProvider("preprod");
  const mnemonic = fs.readFileSync("/tmp/vault-wallet-seed.txt", "utf8").trim().split(" ");
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: "mnemonic", words: mnemonic },
  });
  await wallet.init();
  const tx = new MeshTxBuilder({ fetcher: provider, submitter: provider, evaluator: provider, verbose: true });
  tx.setNetwork("preprod");

  const { POLICY_ID, PLUTUS_SCRIPT, VAULT_ADDRESS } = blueprint;
  const SCRIPT_CBOR = PLUTUS_SCRIPT.code;

  const changeAddress = await wallet.getChangeAddress();
  const utxos = await wallet.getUtxos();
  const subscriberVkh = deserializeAddress(changeAddress).pubKeyHash;
  // Use our own wallet as the provider too (demo: same key acts as both roles).
  const providerVkh = subscriberVkh;

  const tokenBodyHex = (() => {
    let h = Date.now().toString(16);
    if (h.length % 2) h = "0" + h;
    return h;
  })();

  const refLabel = "000643b0";
  const userLabel = "000de140";
  const refAssetName = refLabel + tokenBodyHex;
  const userAssetName = userLabel + tokenBodyHex;

  // Pin "now" to the chain's own tip (minus a safety margin), not the local
  // clock — a wall-clock-derived slot raced ahead of the submitting node's
  // synced tip and every tx was rejected with OutsideValidityIntervalUTxO.
  const tipRes = await fetch("https://preprod.koios.rest/api/v1/tip");
  const [tip] = await tipRes.json();
  const slot = tip.abs_slot - 20;
  const nowMs = slotToBeginUnixTime(slot, SLOT_CONFIG_NETWORK.preprod);
  const CYCLE_INTERVAL_MS = 600_000;
  const BASE_FEE_LOVELACE = 10_000_000;

  const datum = mConStr0([
    providerVkh,
    subscriberVkh,
    POLICY_ID,
    tokenBodyHex,
    1, // memberNumber
    1, // paidCycles
    nowMs + CYCLE_INTERVAL_MS,
  ]);

  tx
    .mintPlutusScriptV3()
    .mint("1", POLICY_ID, refAssetName)
    .mintingScript(SCRIPT_CBOR)
    .mintRedeemerValue(mConStr0([]))
    .mintPlutusScriptV3()
    .mint("1", POLICY_ID, userAssetName)
    .mintingScript(SCRIPT_CBOR)
    .mintRedeemerValue(mConStr0([]))
    .txOut(VAULT_ADDRESS, [
      { unit: "lovelace", quantity: String(BASE_FEE_LOVELACE) },
      { unit: POLICY_ID + refAssetName, quantity: "1" },
    ])
    .txOutInlineDatumValue(datum)
    .txOut(changeAddress, [{ unit: "lovelace", quantity: String(BASE_FEE_LOVELACE) }])
    .txOut(changeAddress, [{ unit: POLICY_ID + userAssetName, quantity: "1" }])
    .invalidBefore(slot)
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const unsigned = await tx.complete();
  const signed = await wallet.signTx(unsigned, true);
  const hash = await wallet.submitTx(signed);
  console.log("SUBSCRIBE TX HASH:", hash);
  fs.writeFileSync(path.join(__dirname, "..", ".last-tx.json"), JSON.stringify({ action: "subscribe", hash, tokenBodyHex }, null, 2));
}

main().catch((e) => {
  console.error("ERR:", e.message || e);
  if (e.stack) console.error(e.stack.split("\n").slice(0, 6).join("\n"));
  process.exit(1);
});
