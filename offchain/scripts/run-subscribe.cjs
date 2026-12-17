// Runs a real Subscribe against the vault on Preprod. Usage:
//   node scripts/run-subscribe.cjs <memberNumber> [salt]
const L = require("./lib.cjs");

async function main() {
  const memberNumber = Number(process.argv[2] ?? 1);
  const salt = Number(process.argv[3] ?? 0);

  const provider = new L.KoiosProvider("preprod");
  const wallet = L.loadWallet(provider);
  await wallet.init();

  const changeAddress = await wallet.getChangeAddress();
  const subscriberVkh = L.core.deserializeAddress(changeAddress).pubKeyHash;
  const providerVkh = subscriberVkh; // demo: one wallet plays both roles
  const utxos = await wallet.getUtxos();

  const tokenBodyHex = L.uniqueTokenBody(salt);
  const refName = L.refAssetName(tokenBodyHex);
  const userName = L.userAssetName(tokenBodyHex);

  const { ms: nowMs, slot } = await L.nowAligned();
  const datum = L.vaultDatum({
    provider: providerVkh,
    subscriber: subscriberVkh,
    policy: L.POLICY_ID,
    tokenBody: tokenBodyHex,
    memberNumber,
    paidCycles: 1,
    nextCharge: nowMs + L.CYCLE_INTERVAL_MS,
  });

  const tx = L.newBuilder(provider);
  tx.mintPlutusScriptV3()
    .mint("1", L.POLICY_ID, refName)
    .mintingScript(L.PLUTUS_SCRIPT.code)
    .mintRedeemerValue(L.rSubscribe())
    .mintPlutusScriptV3()
    .mint("1", L.POLICY_ID, userName)
    .mintingScript(L.PLUTUS_SCRIPT.code)
    .mintRedeemerValue(L.rSubscribe())
    .txOut(L.VAULT_ADDRESS, [
      { unit: "lovelace", quantity: String(L.BASE_FEE_LOVELACE) },
      { unit: L.POLICY_ID + refName, quantity: "1" },
    ])
    .txOutInlineDatumValue(datum)
    .txOut(changeAddress, [{ unit: "lovelace", quantity: String(L.BASE_FEE_LOVELACE) }])
    .txOut(changeAddress, [{ unit: L.POLICY_ID + userName, quantity: "1" }])
    .invalidBefore(slot)
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const hash = await L.signSubmit(wallet, await tx.complete());
  console.log(JSON.stringify({ action: "subscribe", memberNumber, tokenBodyHex, hash }));
}

main().catch((e) => {
  console.error("ERR", e.message || e);
  process.exit(1);
});
