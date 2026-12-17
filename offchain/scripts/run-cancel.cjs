// Runs a real Cancel on a member's vault (burns both NFTs, refunds via change).
//   node scripts/run-cancel.cjs <memberNumber>
const L = require("./lib.cjs");

async function main() {
  const memberNumber = Number(process.argv[2]);

  const provider = new L.KoiosProvider("preprod");
  const wallet = L.loadWallet(provider);
  await wallet.init();

  const vaults = await L.fetchVaultUtxos(provider);
  const utxo = vaults.find((u) => L.parseVaultDatum(u.output.plutusData).memberNumber === memberNumber);
  if (!utxo) throw new Error(`no vault found for member ${memberNumber}`);
  const vault = L.parseVaultDatum(utxo.output.plutusData);

  const changeAddress = await wallet.getChangeAddress();
  const walletUtxos = await wallet.getUtxos();

  const tx = L.newBuilder(provider);
  tx.spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInScript(L.PLUTUS_SCRIPT.code)
    .txInInlineDatumPresent()
    .txInRedeemerValue(L.rCancel())
    .mintPlutusScriptV3()
    .mint("-1", L.POLICY_ID, L.refAssetName(vault.tokenBody))
    .mintingScript(L.PLUTUS_SCRIPT.code)
    .mintRedeemerValue(L.rBurnPair())
    .mintPlutusScriptV3()
    .mint("-1", L.POLICY_ID, L.userAssetName(vault.tokenBody))
    .mintingScript(L.PLUTUS_SCRIPT.code)
    .mintRedeemerValue(L.rBurnPair())
    .requiredSignerHash(vault.subscriber)
    .changeAddress(changeAddress)
    .selectUtxosFrom(walletUtxos);

  const hash = await L.signSubmit(wallet, await tx.complete());
  console.log(JSON.stringify({ action: "cancel", memberNumber, hash }));
}

main().catch((e) => {
  console.error("ERR", e.message || e);
  process.exit(1);
});
