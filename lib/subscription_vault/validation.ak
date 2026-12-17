//// Core validation predicates for the subscription vault.
//// Kept pure and explicit so the validator file reads as a thin wiring layer
//// and each rule can be unit-tested with Transaction fixtures.

use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{InlineDatum, Input, Output, OutputReference, Transaction}
use subscription_vault/types.{
  VaultDatum, cycle_interval_ms, fee_for, ref_asset_name, user_asset_name,
}

// --- small helpers ---------------------------------------------------------

/// Is the transaction signed by `who`?
pub fn signed_by(self: Transaction, who: VerificationKeyHash) -> Bool {
  list.has(self.extra_signatories, who)
}

/// Finite lower bound of the validity range = the "now" we bill from.
/// A `Charge`/`Subscribe` tx MUST set a finite lower bound.
pub fn now_lower_bound(self: Transaction) -> Int {
  expect Finite(lb) = self.validity_range.lower_bound.bound_type
  lb
}

/// Quantity of the Reference NFT inside a value.
pub fn ref_qty(value: assets.Assets, policy: PolicyId, body: ByteArray) -> Int {
  assets.quantity_of(value, policy, ref_asset_name(body))
}

/// The script's own input being spent (resolved from its output reference).
pub fn own_input(self: Transaction, own_ref: OutputReference) -> Output {
  expect Some(Input { output, .. }) =
    list.find(self.inputs, fn(i) { i.output_reference == own_ref })
  output
}

/// The single continuing output paying back to the vault script address.
/// Exactly one is required — splitting the vault is rejected.
pub fn single_vault_output(self: Transaction, script_addr: Address) -> Output {
  expect [only] =
    list.filter(self.outputs, fn(o) { o.address == script_addr })
  only
}

/// Read an inline `VaultDatum` from an output.
pub fn vault_datum_of(output: Output) -> VaultDatum {
  expect InlineDatum(raw) = output.datum
  expect d: VaultDatum = raw
  d
}

// --- per-action rules ------------------------------------------------------

/// TopUp: datum identical, Reference NFT preserved, value only grows.
pub fn check_topup(
  vault: VaultDatum,
  vault_in: Output,
  cont: Output,
) -> Bool {
  let same_datum = vault_datum_of(cont) == vault
  let keeps_ref =
    ref_qty(cont.value, vault.policy, vault.token_body) == 1
  let value_grows =
    assets.lovelace_of(cont.value) >= assets.lovelace_of(vault_in.value)
  same_datum && keeps_ref && value_grows
}

/// Charge: provider-signed, deadline passed, exactly one cycle billed with the
/// tier discount, deadline rescheduled from execution time (no accumulation).
pub fn check_charge(
  self: Transaction,
  vault: VaultDatum,
  vault_in: Output,
  cont: Output,
) -> Bool {
  let now = now_lower_bound(self)
  let new_cycles = vault.paid_cycles + 1
  let fee = fee_for(new_cycles)

  let by_provider = signed_by(self, vault.provider)
  let deadline_passed = now >= vault.next_charge
  let next = vault_datum_of(cont)
  let datum_ok =
    next == VaultDatum {
      ..vault,
      paid_cycles: new_cycles,
      next_charge: now + cycle_interval_ms,
    }
  // Exactly `fee` lovelace leaves the vault, Reference NFT stays put.
  let fee_removed =
    assets.lovelace_of(cont.value) == assets.lovelace_of(vault_in.value) - fee
  let keeps_ref = ref_qty(cont.value, vault.policy, vault.token_body) == 1
  // The provider must actually receive at least the fee.
  let provider_paid = paid_to(self, vault.provider, fee)

  by_provider && deadline_passed && datum_ok && fee_removed && keeps_ref && provider_paid
}

/// Cancel: subscriber-signed, both member NFTs burned, refund to subscriber.
pub fn check_cancel(self: Transaction, vault: VaultDatum) -> Bool {
  let by_subscriber = signed_by(self, vault.subscriber)
  let burned = burns_pair(self, vault.policy, vault.token_body)
  // Some value is returned to the canceller (they build+sign the tx).
  let refunded = paid_to(self, vault.subscriber, 1)
  by_subscriber && burned && refunded
}

/// Subscribe (mint): mint exactly the ref+user pair, lock a fresh vault with
/// paid_cycles = 1 and next_charge = now + interval, holding the Reference NFT.
pub fn check_subscribe(self: Transaction, policy_id: PolicyId) -> Bool {
  // Find the single freshly created vault output under this policy.
  expect Some(vault_out) =
    list.find(
      self.outputs,
      fn(o) {
        when o.address.payment_credential is {
          Script(h) -> h == policy_id
          _ -> False
        }
      },
    )
  let vault = vault_datum_of(vault_out)
  let now = now_lower_bound(self)

  let mints_pair = mints_pair(self, policy_id, vault.token_body)
  let policy_ok = vault.policy == policy_id
  let fresh =
    vault.paid_cycles == 1 && vault.next_charge == now + cycle_interval_ms
  let locks_ref = ref_qty(vault_out.value, policy_id, vault.token_body) == 1
  // First cycle (base fee) is paid to the provider up front.
  let first_paid = paid_to(self, vault.provider, fee_for(1))

  mints_pair && policy_ok && fresh && locks_ref && first_paid
}

/// Burn redeemer: this policy may only ever *remove* tokens in such a tx.
/// The exact ref/user pairing for a membership is asserted by the `Cancel`
/// spend; here we just forbid sneaking a positive mint under a burn redeemer.
pub fn check_burn(self: Transaction, policy_id: PolicyId) -> Bool {
  list.all(
    assets.tokens(self.mint, policy_id) |> dict.to_pairs,
    fn(entry) {
      let Pair(_name, qty) = entry
      qty < 0
    },
  )
}

// --- value / mint helpers --------------------------------------------------

/// Is there an output paying at least `min_lovelace` to this verification key?
fn paid_to(self: Transaction, who: VerificationKeyHash, min_lovelace: Int) -> Bool {
  list.any(
    self.outputs,
    fn(o) {
      when o.address.payment_credential is {
        VerificationKey(h) ->
          h == who && assets.lovelace_of(o.value) >= min_lovelace
        _ -> False
      }
    },
  )
}

/// Mint field has exactly +1 ref and +1 user for `body` under `policy`.
fn mints_pair(self: Transaction, policy: PolicyId, body: ByteArray) -> Bool {
  assets.quantity_of(self.mint, policy, ref_asset_name(body)) == 1 && assets.quantity_of(
    self.mint,
    policy,
    user_asset_name(body),
  ) == 1
}

/// Mint field has exactly -1 ref and -1 user for `body` under `policy`.
fn burns_pair(self: Transaction, policy: PolicyId, body: ByteArray) -> Bool {
  assets.quantity_of(self.mint, policy, ref_asset_name(body)) == -1 && assets.quantity_of(
    self.mint,
    policy,
    user_asset_name(body),
  ) == -1
}

// --- Batch Collect (Withdraw-Zero Trick) -----------------------------------

/// Is this output locked at the vault script address?
fn is_vault_output(o: Output, policy: PolicyId) -> Bool {
  o.address.payment_credential == Script(policy)
}

/// Spend side of a batched charge: just confirm the withdraw-zero validator
/// runs this tx (it does the real work once for every vault).
pub fn withdraw_present(self: Transaction, policy: PolicyId) -> Bool {
  list.any(
    self.withdrawals,
    fn(w) {
      let Pair(cred, _amount) = w
      cred == Script(policy)
    },
  )
}

/// Withdraw side: validate EVERY vault being charged in this tx exactly once.
/// Each vault is paired with its continuing output by `token_body` (unique per
/// membership), so no input can be double-counted and every charged vault must
/// produce its own correctly-updated output. Fees are summed and the provider
/// must receive the full total — closing the double-satisfaction hole.
pub fn check_batch_charge(self: Transaction, own: PolicyId) -> Bool {
  let now = now_lower_bound(self)
  let vault_inputs =
    list.filter(self.inputs, fn(i) { is_vault_output(i.output, own) })

  when vault_inputs is {
    [] -> False
    [first, ..] -> {
      let provider = vault_datum_of(first.output).provider
      let total_fee =
        list.foldr(
          vault_inputs,
          0,
          fn(i, acc) {
            acc + fee_for(vault_datum_of(i.output).paid_cycles + 1)
          },
        )
      let each_ok =
        list.all(
          vault_inputs,
          fn(i) { charge_one(self, i.output, now, provider, own) },
        )
      each_ok && signed_by(self, provider) && paid_to(self, provider, total_fee)
    }
  }
}

/// Validate a single vault within a batch: deadline passed, one matching
/// continuing output with +1 cycle, tier fee removed, Reference NFT kept.
fn charge_one(
  self: Transaction,
  vault_in: Output,
  now: Int,
  provider: VerificationKeyHash,
  own: PolicyId,
) -> Bool {
  let vault = vault_datum_of(vault_in)
  let new_cycles = vault.paid_cycles + 1
  let fee = fee_for(new_cycles)

  expect [cont] =
    list.filter(
      self.outputs,
      fn(o) {
        is_vault_output(o, own) && vault_datum_of(o).token_body == vault.token_body
      },
    )

  and {
    vault.provider == provider,
    now >= vault.next_charge,
    vault_datum_of(cont) == VaultDatum {
      ..vault,
      paid_cycles: new_cycles,
      next_charge: now + cycle_interval_ms,
    },
    assets.lovelace_of(cont.value) == assets.lovelace_of(vault_in.value) - fee,
    ref_qty(cont.value, vault.policy, vault.token_body) == 1,
  }
}
