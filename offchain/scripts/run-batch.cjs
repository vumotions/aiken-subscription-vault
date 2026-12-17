// Runs a real Batch Collect across several overdue vaults in one transaction
// (Withdraw-Zero Trick: a single withdrawal validates every spend).
//   node scripts/run-batch.cjs <memberNumber...>
const L = require("./lib.cjs");

async function main() {
  const members = process.argv.slice(2).map(Number);
  if (members.length === 0) throw new Error("usage: run-batch.cjs <member...>");

  const provider = new L.KoiosProvider("preprod");
  const wallet = L.loadWallet(provider);
  await wallet.init();

  const vaults = await L.fetchVaultUtxos(provider);
  const targets = members.map((m) => {
    const utxo = vaults.find((u) => L.parseVaultDatum(u.output.plutusData).memberNumber === m);
    if (!utxo) throw new Error(`no vault found for member ${m}`);
    return { utxo, vault: L.parseVaultDatum(utxo.output.plutusData) };
  });

  const changeAddress = await wallet.getChangeAddress();
  const walletUtxos = await wallet.getUtxos();
  const { ms: nowMs, slot } = await L.nowAligned();

  for (const { vault } of targets) {
    if (nowMs < vault.nextCharge) {
      const waitS = Math.ceil((vault.nextCharge - nowMs) / 1000);
      throw new Error(`member ${vault.memberNumber} not overdue yet — ${waitS}s remaining`);
    }
  }

  const tx = L.newBuilderNoEval(provider);
  let totalFee = 0;
  let providerVkh = "";
  for (const { utxo, vault } of targets) {
    providerVkh = vault.provider;
    const newCycles = vault.paidCycles + 1;
    const fee = L.feeFor(newCycles);
    totalFee += fee;
    const next = { ...vault, paidCycles: newCycles, nextCharge: nowMs + L.CYCLE_INTERVAL_MS };
    // Manual exUnits: Koios's evaluator returned no units for the withdrawal
    // redeemer on this multi-script tx; supplying budgets directly skips
    // client-side evaluation entirely — the node still re-validates real
    // Plutus execution at submission time regardless.
    tx.spendingPlutusScriptV3()
      .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
      .txInScript(L.PLUTUS_SCRIPT.code)
      .txInInlineDatumPresent()
      .txInRedeemerValue(L.rChargeViaBatch(), "Mesh", { mem: 1_000_000, steps: 400_000_000 })
      .txOut(L.VAULT_ADDRESS, [
        { unit: "lovelace", quantity: String(L.lovelaceOf(utxo) - fee) },
        { unit: L.POLICY_ID + L.refAssetName(vault.tokenBody), quantity: "1" },
      ])
      .txOutInlineDatumValue(L.vaultDatum(next));
  }

  tx.withdrawalPlutusScriptV3()
    .withdrawal(L.REWARD_ADDRESS, "0")
    .withdrawalScript(L.PLUTUS_SCRIPT.code)
    .withdrawalRedeemerValue(L.rCollect(), "Mesh", { mem: 1_500_000, steps: 600_000_000 })
    .txOut(L.enterpriseAddress(providerVkh), [{ unit: "lovelace", quantity: String(totalFee) }])
    .requiredSignerHash(providerVkh)
    .invalidBefore(slot)
    .changeAddress(changeAddress)
    .selectUtxosFrom(walletUtxos);

  const hash = await L.signSubmit(wallet, await tx.complete());
  console.log(JSON.stringify({ action: "batchCollect", members, totalFeeLovelace: totalFee, hash }));
}

main().catch((e) => {
  console.error("ERR", e.message || e);
  if (e.stack) console.error(e.stack);
  process.exit(1);
});
