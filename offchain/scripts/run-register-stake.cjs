// One-time: registers the vault script's stake credential so its reward
// address can later be withdrawn from (even a 0-ADA Withdraw-Zero-Trick
// withdrawal) — Conway-era ledger rules reject ConwayWithdrawalsMissingAccounts
// for any unregistered account, including zero-value withdrawals.
const L = require("./lib.cjs");

async function main() {
  const provider = new L.KoiosProvider("preprod");
  const wallet = L.loadWallet(provider);
  await wallet.init();

  const changeAddress = await wallet.getChangeAddress();
  const utxos = await wallet.getUtxos();
  const pp = await provider.fetchProtocolParameters();
  const deposit = Number(pp.stakeKeyDeposit ?? 2_000_000);

  // A SCRIPT stake credential must witness its own registration — the plain
  // registerStakeCertificate() helper assumes a key credential and omits the
  // witness entirely ("needs a witness: { native } or { plutus, redeemer }").
  // Manual exUnits + no-eval builder for the same reason as Batch Collect:
  // Koios's evaluator has previously returned no units for this script's
  // non-spend purposes.
  const tx = L.newBuilderNoEval(provider);
  tx.registerStakeCertificate(L.REWARD_ADDRESS, deposit)
    .certificateScript(L.PLUTUS_SCRIPT.code, "V3")
    .certificateRedeemerValue(L.rPublish(), "Mesh", { mem: 1_000_000, steps: 400_000_000 })
    .changeAddress(changeAddress)
    .selectUtxosFrom(utxos);

  const hash = await L.signSubmit(wallet, await tx.complete());
  console.log(JSON.stringify({ action: "registerStake", rewardAddress: L.REWARD_ADDRESS, deposit, hash }));
}

main().catch((e) => {
  console.error("ERR", e.message || e);
  if (e.stack) console.error(e.stack);
  process.exit(1);
});
