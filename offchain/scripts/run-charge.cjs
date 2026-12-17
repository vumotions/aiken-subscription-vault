// Runs a real single Charge on a member's vault (provider pulls one cycle's
// fee, tier-discounted, only once the deadline has passed).
//   node scripts/run-charge.cjs <memberNumber>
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

  const { ms: nowMs, slot } = await L.nowAligned();
  if (nowMs < vault.nextCharge) {
    const waitS = Math.ceil((vault.nextCharge - nowMs) / 1000);
    throw new Error(`deadline not reached yet — ${waitS}s remaining (nextCharge=${vault.nextCharge}, now=${nowMs})`);
  }

  const newCycles = vault.paidCycles + 1;
  const fee = L.feeFor(newCycles);
  const next = { ...vault, paidCycles: newCycles, nextCharge: nowMs + L.CYCLE_INTERVAL_MS };

  const tx = L.newBuilder(provider);
  tx.spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInScript(L.PLUTUS_SCRIPT.code)
    .txInInlineDatumPresent()
    .txInRedeemerValue(L.rCharge())
    .txOut(L.VAULT_ADDRESS, [
      { unit: "lovelace", quantity: String(L.lovelaceOf(utxo) - fee) },
      { unit: L.POLICY_ID + L.refAssetName(vault.tokenBody), quantity: "1" },
    ])
    .txOutInlineDatumValue(L.vaultDatum(next))
    .txOut(L.enterpriseAddress(vault.provider), [{ unit: "lovelace", quantity: String(fee) }])
    .requiredSignerHash(vault.provider)
    .invalidBefore(slot)
    .changeAddress(changeAddress)
    .selectUtxosFrom(walletUtxos);

  const hash = await L.signSubmit(wallet, await tx.complete());
  console.log(JSON.stringify({
    action: "charge",
    memberNumber,
    fromCycle: vault.paidCycles,
    toCycle: newCycles,
    tierBefore: L.tierOf(vault.paidCycles),
    tierAfter: L.tierOf(newCycles),
    feeLovelace: fee,
    hash,
  }));
}

main().catch((e) => {
  console.error("ERR", e.message || e);
  if (e.stack) console.error(e.stack);
  process.exit(1);
});
