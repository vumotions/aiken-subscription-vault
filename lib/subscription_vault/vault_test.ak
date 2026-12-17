//// Transaction-level tests for the subscription vault: happy paths and the
//// attack scenarios the assessment requires (early charge, wrong discount,
//// datum tamper, fake NFT, wrong signer, vault splitting, burn abuse).

use aiken/interval
use cardano/address
use cardano/assets.{Assets}
use cardano/transaction.{InlineDatum, NoDatum, Output, Transaction}
use subscription_vault/types.{VaultDatum, ref_asset_name, user_asset_name}
use subscription_vault/validation.{
  check_cancel, check_charge, check_subscribe, check_topup,
}

const policy = #"00000000000000000000000000000000000000000000000000000001"

const provider = #"00000000000000000000000000000000000000000000000000000002"

const subscriber = #"00000000000000000000000000000000000000000000000000000003"

const stranger = #"00000000000000000000000000000000000000000000000000000004"

const body = #"cafe01"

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

fn script_addr() -> address.Address {
  address.from_script(policy)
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

fn at(now: Int) -> interval.Interval {
  interval.after(now)
}

fn tx(outputs: List<Output>, mint: Assets, sigs: List<ByteArray>, now: Int) -> Transaction {
  Transaction {
    ..transaction.placeholder,
    outputs: outputs,
    mint: mint,
    extra_signatories: sigs,
    validity_range: at(now),
  }
}

// --- TopUp -----------------------------------------------------------------

test topup_ok() {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = vault_out(60_000_000, d, 1)
  check_topup(d, vin, cont)
}

test topup_rejects_datum_change() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  // attacker bumps paid_cycles for free
  let cont = vault_out(60_000_000, datum(5, deadline), 1)
  check_topup(d, vin, cont)
}

test topup_rejects_ref_nft_removed() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = vault_out(60_000_000, d, 0)
  check_topup(d, vin, cont)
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
  let t = tx([cont, pay(provider, 9_000_000)], assets.zero, [provider], deadline)
  check_charge(t, d, vin, cont)
}

test charge_rejects_before_deadline() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  // now is one ms before the deadline
  let t =
    tx([cont, pay(provider, 9_000_000)], assets.zero, [provider], deadline - 1)
  check_charge(t, d, vin, cont)
}

test charge_rejects_non_provider() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  let cont = charge_cont(41_000_000)
  let t = tx([cont, pay(provider, 9_000_000)], assets.zero, [stranger], deadline)
  check_charge(t, d, vin, cont)
}

test charge_rejects_wrong_fee() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  // only removes 8 ADA but tier is Silver (9 ADA)
  let cont = charge_cont(42_000_000)
  let t = tx([cont, pay(provider, 9_000_000)], assets.zero, [provider], deadline)
  check_charge(t, d, vin, cont)
}

test charge_rejects_bad_reschedule() fail {
  let d = datum(2, deadline)
  let vin = vault_out(50_000_000, d, 1)
  // keeps the old deadline instead of now + interval
  let cont = vault_out(41_000_000, datum(3, deadline), 1)
  let t = tx([cont, pay(provider, 9_000_000)], assets.zero, [provider], deadline)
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

test subscribe_ok() {
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  let t =
    tx([vout, pay(provider, 10_000_000)], mint_pair(), [subscriber], deadline)
  check_subscribe(t, policy)
}

test subscribe_rejects_wrong_initial_cycles() fail {
  // starts at paid_cycles = 2 to fake a higher tier
  let fresh = datum(2, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  let t =
    tx([vout, pay(provider, 10_000_000)], mint_pair(), [subscriber], deadline)
  check_subscribe(t, policy)
}

test subscribe_rejects_without_first_payment() fail {
  let fresh = datum(1, deadline + 600_000)
  let vout = vault_out(10_000_000, fresh, 1)
  // provider is not paid the first cycle
  let t = tx([vout], mint_pair(), [subscriber], deadline)
  check_subscribe(t, policy)
}
