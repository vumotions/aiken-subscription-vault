//// Transaction-level tests for the subscription vault: happy paths and the
//// attack scenarios the assessment requires (early charge, wrong discount,
//// datum tamper, fake NFT, wrong signer, vault splitting, burn abuse).

use aiken/collection/list
use aiken/interval
use cardano/address
use cardano/assets.{Assets}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction,
}
use subscription_vault/raw_datum
use subscription_vault/types.{
  VaultDatum, ref_asset_name, token_body_of, user_asset_name,
}
use subscription_vault/validation.{
  check_batch_charge, check_burn, check_cancel, check_charge, check_subscribe,
  check_topup,
}

const policy = #"00000000000000000000000000000000000000000000000000000001"

const provider = #"00000000000000000000000000000000000000000000000000000002"

const subscriber = #"00000000000000000000000000000000000000000000000000000003"

const stranger = #"00000000000000000000000000000000000000000000000000000004"

/// The input every Subscribe fixture spends; the body derives from it.
const seed =
  OutputReference {
    transaction_id: #"5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed",
    output_index: 3,
  }

const body = token_body_of(seed)

const deadline = 1_000_000

fn datum(paid_cycles: Int, next_charge: Int) -> VaultDatum {
  VaultDatum {
    provider,
    subscriber,
    policy,
    token_body: body,
    member_number: 7,
    paid_cycles,
    next_charge,
  }
}

/// Hash of the vault (spend) script; the member-NFT policy is a separate
/// script, so the two hashes differ.
const vault_hash = #"00000000000000000000000000000000000000000000000000000005"

fn script_addr() -> address.Address {
  address.from_script(vault_hash)
}

fn vault_value(lovelace: Int, ref_count: Int) -> Assets {
  assets.from_lovelace(lovelace)
    |> assets.add(policy, ref_asset_name(body), ref_count)
}

fn vault_out(lovelace: Int, d: VaultDatum, ref_count: Int) -> Output {
  Output {
    address: script_addr(),
    value: vault_value(lovelace, ref_count),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn pay(vkh: ByteArray, lovelace: Int) -> Output {
  Output {
    address: address.from_verification_key(vkh),
    value: assets.from_lovelace(lovelace),
    datum: NoDatum,
    reference_script: None,
  }
}

/// A validity range starting at `now`, one minute wide.
fn at(now: Int) -> interval.Interval {
  interval.between(now, now + 60_000)
}

fn tx(
  outputs: List<Output>,
  mint: Assets,
  sigs: List<ByteArray>,
  now: Int,
) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    outputs,
    mint,
    extra_signatories: sigs,
    validity_range: at(now),
  }
}

// --- TopUp -----------------------------------------------------------------

test topup_ok() {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = vault_out(60_000_000, d, 1)
  check_topup(vin, cont)
}

test topup_rejects_datum_change() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  // attacker bumps paid_cycles for free
  let cont = vault_out(60_000_000, datum(5, deadline), 1)
  check_topup(vin, cont)
}

test topup_rejects_ref_nft_removed() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = vault_out(60_000_000, d, 0)
  check_topup(vin, cont)
}

// --- Charge ----------------------------------------------------------------

// Silver tier: paid_cycles 2 -> 3, fee 9 ADA, reschedule +10 min.
fn charge_cont(lovelace: Int) -> Output {
  vault_out(lovelace, datum(3, deadline + 600_000), 1)
}

test charge_ok() {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  let t = tx(
    [cont, pay(provider, 9_000_000)],
    assets.zero,
    [provider],
    deadline,
  )
  check_charge(t, d, vin, cont)
}

test charge_rejects_before_deadline() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  // now is one ms before the deadline
  let t = tx(
    [cont, pay(provider, 9_000_000)],
    assets.zero,
    [provider],
    deadline - 1,
  )
  check_charge(t, d, vin, cont)
}

test charge_rejects_non_provider() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  let t = tx(
    [cont, pay(provider, 9_000_000)],
    assets.zero,
    [stranger],
    deadline,
  )
  check_charge(t, d, vin, cont)
}

test charge_rejects_wrong_fee() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  // only removes 8 ADA but tier is Silver (9 ADA)
  let cont = charge_cont(42_000_000)
  let t = tx(
    [cont, pay(provider, 9_000_000)],
    assets.zero,
    [provider],
    deadline,
  )
  check_charge(t, d, vin, cont)
}

test charge_rejects_bad_reschedule() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  // keeps the old deadline instead of now + interval
  let cont = vault_out(41_000_000, datum(3, deadline), 1)
  let t = tx(
    [cont, pay(provider, 9_000_000)],
    assets.zero,
    [provider],
    deadline,
  )
  check_charge(t, d, vin, cont)
}

test charge_rejects_no_provider_payment() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  // fee leaves the vault but no output pays the provider
  let t = tx([cont], assets.zero, [provider], deadline)
  check_charge(t, d, vin, cont)
}

// --- Cancel ----------------------------------------------------------------

fn burn_pair() -> Assets {
  assets.zero
    |> assets.add(policy, ref_asset_name(body), -1)
    |> assets.add(policy, user_asset_name(body), -1)
}

test cancel_ok() {
  let d = datum(3, deadline)
  let t = tx([pay(subscriber, 40_000_000)], burn_pair(), [subscriber], deadline)
  check_cancel(t, d)
}

test cancel_rejects_non_subscriber() fail {
  let d = datum(3, deadline)
  let t = tx([pay(subscriber, 40_000_000)], burn_pair(), [stranger], deadline)
  check_cancel(t, d)
}

test cancel_rejects_without_burn() fail {
  let d = datum(3, deadline)
  // tokens not burned — subscriber tries to keep the NFTs
  let t = tx([pay(subscriber, 40_000_000)], assets.zero, [subscriber], deadline)
  check_cancel(t, d)
}

// --- Subscribe (mint) ------------------------------------------------------

fn mint_pair() -> Assets {
  assets.zero
    |> assets.add(policy, ref_asset_name(body), 1)
    |> assets.add(policy, user_asset_name(body), 1)
}

/// A Subscribe tx: spends the seed input, mints, pays the given outputs.
fn sub_tx(outputs: List<Output>) -> Transaction {
  Transaction {
    ..tx(outputs, mint_pair(), [subscriber], deadline),
    inputs: [
      Input { output_reference: seed, output: pay(subscriber, 50_000_000) },
    ],
  }
}

test subscribe_ok() {
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  check_subscribe(
    sub_tx([vout, pay(provider, 10_000_000)]),
    policy,
    vault_hash,
    seed,
  )
}

test subscribe_rejects_wrong_initial_cycles() fail {
  // starts at paid_cycles = 2 to fake a higher tier
  let fresh = datum(2, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  check_subscribe(
    sub_tx([vout, pay(provider, 10_000_000)]),
    policy,
    vault_hash,
    seed,
  )
}

test subscribe_rejects_without_first_payment() fail {
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  // provider is not paid the first cycle
  check_subscribe(sub_tx([vout]), policy, vault_hash, seed)
}

// --- Batch Collect (Withdraw-Zero) -----------------------------------------

fn dat_b(b: ByteArray, cycles: Int, next: Int) -> VaultDatum {
  VaultDatum {
    provider,
    subscriber,
    policy,
    token_body: b,
    member_number: 0,
    paid_cycles: cycles,
    next_charge: next,
  }
}

fn vout_b(lovelace: Int, d: VaultDatum) -> Output {
  Output {
    address: script_addr(),
    value: assets.from_lovelace(lovelace)
      |> assets.add(policy, ref_asset_name(d.token_body), 1),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

fn vin_b(idx: Int, out: Output) -> Input {
  Input {
    output_reference: OutputReference {
      transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
      output_index: idx,
    },
    output: out,
  }
}

fn btx(inputs: List<Input>, outputs: List<Output>, now: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    inputs,
    outputs,
    extra_signatories: [provider],
    withdrawals: [Pair(address.Script(policy), 0)],
    validity_range: at(now),
  }
}

// 3 memberships: Silver(9), Gold(8), Bronze(10) -> total 27 ADA to provider.
fn batch_inputs() -> List<Input> {
  [
    vin_b(0, vout_b(50_000_000, dat_b(#"a1", 2, deadline))),
    vin_b(1, vout_b(30_000_000, dat_b(#"a2", 5, deadline))),
    vin_b(2, vout_b(20_000_000, dat_b(#"a3", 1, deadline))),
  ]
}

fn batch_conts() -> List<Output> {
  [
    vout_b(41_000_000, dat_b(#"a1", 3, deadline + 600_000)),
    vout_b(22_000_000, dat_b(#"a2", 6, deadline + 600_000)),
    vout_b(10_000_000, dat_b(#"a3", 2, deadline + 600_000)),
  ]
}

test batch_collect_ok() {
  let outs = list.concat(batch_conts(), [pay(provider, 27_000_000)])
  let t = btx(batch_inputs(), outs, deadline)
  check_batch_charge(t, vault_hash)
}

test batch_rejects_underpaid_provider() fail {
  // provider receives 26 instead of 27 ADA total
  let outs = list.concat(batch_conts(), [pay(provider, 26_000_000)])
  let t = btx(batch_inputs(), outs, deadline)
  check_batch_charge(t, vault_hash)
}

test batch_rejects_missing_continuing_output() fail {
  // drop the third vault's continuing output
  expect [c1, c2, _c3] = batch_conts()
  let outs = [c1, c2, pay(provider, 27_000_000)]
  let t = btx(batch_inputs(), outs, deadline)
  check_batch_charge(t, vault_hash)
}

// --- Hardening that came with the budget rewrite ----------------------------

test topup_rejects_extra_token() fail {
  // a top-up may not slip another token into the vault
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = Output {
    ..vault_out(60_000_000, d, 1),
    value: vault_value(60_000_000, 1) |> assets.add(stranger, #"6a756e6b", 1),
  }
  check_topup(vin, cont)
}

test batch_rejects_swapped_outputs() fail {
  // continuing outputs must follow the vault inputs' order
  expect [c1, c2, c3] = batch_conts()
  let outs = [c2, c1, c3, pay(provider, 27_000_000)]
  let t = btx(batch_inputs(), outs, deadline)
  check_batch_charge(t, vault_hash)
}

test batch_rejects_mixed_providers() fail {
  // one batch charges one provider's vaults only
  let other = VaultDatum { ..dat_b(#"a2", 5, deadline), provider: stranger }
  let inputs = [
    vin_b(0, vout_b(50_000_000, dat_b(#"a1", 2, deadline))),
    vin_b(1, vout_b(30_000_000, other)),
  ]
  let outs = [
    vout_b(41_000_000, dat_b(#"a1", 3, deadline + 600_000)),
    vout_b(
      22_000_000,
      VaultDatum { ..other, paid_cycles: 6, next_charge: deadline + 600_000 },
    ),
    pay(provider, 17_000_000),
  ]
  check_batch_charge(btx(inputs, outs, deadline), vault_hash)
}

test batch_rejects_vault_moved_to_other_stake() fail {
  // the continuing output must stay at the exact vault address
  expect [c1, c2, c3] = batch_conts()
  let moved = Output {
    ..c1,
    address: address.from_script(vault_hash)
      |> address.with_delegation_key(stranger),
  }
  let t = btx(
    batch_inputs(),
    [moved, c2, c3, pay(provider, 27_000_000)],
    deadline,
  )
  check_batch_charge(t, vault_hash)
}

test datum_policy_reads_the_policy_field() {
  let raw: Data = datum(2, deadline)
  raw_datum.policy(raw_datum.fields(raw)) == policy
}

test charged_rebuilds_the_next_datum() {
  let raw: Data = datum(2, deadline)
  let expected: Data = datum(3, deadline + 600_000)
  raw_datum.charged(raw_datum.fields(raw), 2, deadline) == expected
}

// --- Security review fixes ----------------------------------------------------

test topup_rejects_zero_increase() fail {
  // re-spending a vault for free would let anyone race its owners' txs
  let d = datum(2, deadline)
  check_topup(vault_out(50_000_000, d, 1), vault_out(50_000_000, d, 1))
}

test topup_rejects_reference_script() fail {
  // a script riding on the vault would tax every later spend
  let d = datum(2, deadline)
  let cont = Output {
    ..vault_out(60_000_000, d, 1),
    reference_script: Some(
      #"00000000000000000000000000000000000000000000000000000009",
    ),
  }
  check_topup(vault_out(50_000_000, d, 1), cont)
}

test charge_rejects_backdating_window() fail {
  // a range wider than the window could set "now" far in the past
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  let t = Transaction {
    ..tx([cont, pay(provider, 9_000_000)], assets.zero, [provider], deadline),
    validity_range: interval.between(deadline, deadline + 3_600_000),
  }
  check_charge(t, d, vin, cont)
}

test charge_rejects_open_upper_bound() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  let t = Transaction {
    ..tx([cont, pay(provider, 9_000_000)], assets.zero, [provider], deadline),
    validity_range: interval.after(deadline),
  }
  check_charge(t, d, vin, cont)
}

test subscribe_rejects_body_not_from_seed() fail {
  // a chosen body (e.g. a copy of someone else's) is refused
  let other = OutputReference { ..seed, output_index: 4 }
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  check_subscribe(
    sub_tx([vout, pay(provider, 10_000_000)]),
    policy,
    vault_hash,
    other,
  )
}

test subscribe_rejects_unspent_seed() fail {
  // the seed must be consumed, or one seed could back many subscriptions
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  let t = Transaction {
    ..sub_tx([vout, pay(provider, 10_000_000)]),
    inputs: [],
  }
  check_subscribe(t, policy, vault_hash, seed)
}

test token_body_matches_offchain_derivation() {
  // Same value offchain/lib/tx.ts computes for this seed (blake2b-256 of
  // index byte ++ tx id, first 16 bytes): the two sides must never drift.
  token_body_of(seed) == #"7033aa05f71d167a15a99aedf0786b6c"
}

// --- Independent audit: regressions ---------------------------------------

test subscribe_rejects_without_subscriber_signature() fail {
  // a vault opened in someone else's name, signed only by the opener
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  let t = Transaction {
    ..sub_tx([vout, pay(provider, 10_000_000)]),
    extra_signatories: [provider],
  }
  check_subscribe(t, policy, vault_hash, seed)
}

test subscribe_rejects_oversized_member_number() fail {
  // a number off-chain code cannot re-encode would wedge every batch
  let fresh = VaultDatum {
    ..datum(1, deadline + 600_000),
    member_number: 4_294_967_296,
  }
  let vout = vault_out(10_000_000, fresh, 1)
  check_subscribe(
    sub_tx([vout, pay(provider, 10_000_000)]),
    policy,
    vault_hash,
    seed,
  )
}

test burn_pair_ok() {
  let t = Transaction {
    ..transaction.placeholder,
    mint: assets.zero
      |> assets.add(policy, ref_asset_name(body), -1)
      |> assets.add(policy, user_asset_name(body), -1),
  }
  check_burn(t, policy, body)
}

test burn_rejects_user_nft_alone() fail {
  // burning only the User NFT would leave a vault no Cancel can close
  let t = Transaction {
    ..transaction.placeholder,
    mint: assets.zero |> assets.add(policy, user_asset_name(body), -1),
  }
  check_burn(t, policy, body)
}
