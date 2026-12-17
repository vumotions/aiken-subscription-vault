// Runs a real TopUp on a member's vault. Usage:
//   node scripts/run-topup.cjs <memberNumber> <addLovelace>
const L = require("./lib.cjs");

async function main() {
  const memberNumber = Number(process.argv[2]);
  const addLovelace = Number(process.argv[3] ?? 5_000_000);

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
    .txInRedeemerValue(L.rTopUp())
    .txOut(L.VAULT_ADDRESS, [
      { unit: "lovelace", quantity: String(L.lovelaceOf(utxo) + addLovelace) },
      { unit: L.POLICY_ID + L.refAssetName(vault.tokenBody), quantity: "1" },
    ])
    .txOutInlineDatumValue(L.vaultDatum(vault))
    .changeAddress(changeAddress)
    .selectUtxosFrom(walletUtxos);

  const hash = await L.signSubmit(wallet, await tx.complete());
  console.log(JSON.stringify({ action: "topup", memberNumber, addLovelace, hash }));
}

main().catch((e) => {
  console.error("ERR", e.message || e);
  process.exit(1);
});
