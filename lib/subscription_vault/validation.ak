//// Core validation predicates for the subscription vault.
//// Kept pure and explicit so the validator file reads as a thin wiring layer
//// and each rule can be unit-tested with Transaction fixtures.
////
//// Written for the smallest execution budget the rules allow, because every
//// unit of memory and CPU is paid for in the transaction fee:
////   * a continuing vault output is checked by comparing its datum and its
////     non-ADA assets to the expected values as raw data, which needs no
////     decoding of the output's datum or a walk through its token map;
////   * lovelace is read with the stdlib's `expect_lovelace_of`, which takes
////     the head of the value map (ADA always sorts first in a tx output);
////   * Batch Collect pairs vault inputs with their continuing outputs by
////     position in one pass, instead of searching all outputs per vault.

use aiken/collection/list
use aiken/crypto.{ScriptHash, VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Credential, Script, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction,
}
use subscription_vault/raw_datum
use subscription_vault/types.{
  cycle_interval_ms, fee_for, max_validity_ms, min_topup_lovelace,
  ref_asset_name, token_body_of, user_asset_name,
}

// --- small helpers ---------------------------------------------------------

/// Is the transaction signed by `who`?
pub fn signed_by(self: Transaction, who: VerificationKeyHash) -> Bool {
  list.has(self.extra_signatories, who)
}

/// "Now" = the validity range's lower bound, the time a charge is billed
/// from. Both bounds must be finite and at most `max_validity_ms` apart: the
/// ledger rejects a tx after its upper bound, so the lower bound is never
/// more than that window behind the real time.
pub fn now_lower_bound(self: Transaction) -> Int {
  expect Finite(lb) = self.validity_range.lower_bound.bound_type
  expect Finite(ub) = self.validity_range.upper_bound.bound_type
  expect ub - lb <= max_validity_ms
  lb
}

/// The script's own input being spent (resolved from its output reference).
pub fn own_input(self: Transaction, own_ref: OutputReference) -> Output {
  expect Some(Input { output, .. }) = transaction.find_input(
    self.inputs,
    own_ref,
  )
  output
}

/// The single continuing output paying back to the vault script address.
/// Exactly one is required — splitting the vault is rejected.
pub fn single_vault_output(
  self: Transaction,
  script_addr: address.Address,
) -> Output {
  expect [only] = list.filter(self.outputs, fn(o) { o.address == script_addr })
  only
}

/// Lovelace in a tx output value (ADA is always the first entry).
fn ada(value: assets.Assets) -> Int {
  assets.expect_lovelace_of(value)
}

/// The value with its ADA entry dropped — the vault's member NFT (and nothing
/// else) must survive every state transition unchanged.
fn tokens_of(value: assets.Assets) -> assets.Assets {
  assets.expect_tail(value)
}

// --- per-action rules ------------------------------------------------------

/// TopUp: datum identical, member NFT kept (and no other token added), value
/// only grows. Needs no datum decoding at all.
pub fn check_topup(vault_in: Output, cont: Output) -> Bool {
  and {
    cont.datum == vault_in.datum,
    tokens_of(cont.value) == tokens_of(vault_in.value),
    ada(cont.value) >= ada(vault_in.value) + min_topup_lovelace,
    // No script riding along: every later spend would pay its bytes' fee.
    cont.reference_script == None,
  }
}

/// Charge: provider-signed and paid, plus the shared per-vault rule
/// (`charge_one`): deadline passed, tier fee billed, deadline rescheduled.
pub fn check_charge(
  self: Transaction,
  raw: Data,
  vault_in: Output,
  cont: Output,
) -> Bool {
  let fs = raw_datum.fields(raw)
  let provider = raw_datum.provider(fs)
  // Same per-vault rule as Batch Collect (one shared copy in the script).
  let fee = charge_one(fs, vault_in, cont, now_lower_bound(self))
  and {
    signed_by(self, provider),
    // The provider must actually receive at least the fee.
    paid_to(self.outputs, provider, fee),
  }
}

/// Cancel: subscriber-signed, both member NFTs burned, refund to subscriber.
pub fn check_cancel(self: Transaction, raw: Data) -> Bool {
  let fs = raw_datum.fields(raw)
  let subscriber = raw_datum.subscriber(fs)
  and {
    signed_by(self, subscriber),
    mints_exactly(self, raw_datum.policy(fs), raw_datum.token_body(fs), -1),
    // Some value is returned to the canceller (they build+sign the tx).
    paid_to(self.outputs, subscriber, 1),
  }
}

/// Subscribe (mint): mint exactly the ref+user pair, lock a fresh vault with
/// paid_cycles = 1 and next_charge = now + interval, holding the Reference NFT.
pub fn check_subscribe(
  self: Transaction,
  policy_id: PolicyId,
  vault_hash: ScriptHash,
  seed: OutputReference,
) -> Bool {
  let vault = Script(vault_hash)
  // Find the freshly created vault output (locked by the vault script).
  expect Some(vault_out) = list.find(
    self.outputs,
    fn(o) { o.address.payment_credential == vault },
  )
  expect InlineDatum(raw) = vault_out.datum
  let fs = raw_datum.validated(raw)
  let body = raw_datum.token_body(fs)
  let cs = raw_datum.counters(fs)
  and {
    raw_datum.policy(fs) == policy_id,
    // Nobody can open a vault in someone else's name.
    signed_by(self, raw_datum.subscriber(fs)),
    // Unique body: derived from an input this tx consumes.
    body == token_body_of(seed),
    transaction.find_input(self.inputs, seed) != None,
    mints_exactly(self, policy_id, body, 1),
    vault_out.reference_script == None,
    raw_datum.paid_cycles(cs) == 1,
    raw_datum.next_charge(cs) == now_lower_bound(self) + cycle_interval_ms,
    // The vault holds the Reference NFT and no other token.
    tokens_of(vault_out.value) == assets.from_asset(
      policy_id,
      ref_asset_name(body),
      1,
    ),
    // First cycle (base fee) is paid to the provider up front.
    paid_to(self.outputs, raw_datum.provider(fs), fee_for(1)),
  }
}

/// Burn redeemer: this policy may only ever *remove* tokens in such a tx.
/// The exact ref/user pairing for a membership is asserted by the `Cancel`
/// spend; here we just forbid sneaking a positive mint under a burn redeemer.
pub fn check_burn(
  self: Transaction,
  policy_id: PolicyId,
  body: ByteArray,
) -> Bool {
  mints_exactly(self, policy_id, body, -1)
}

// --- value / mint helpers --------------------------------------------------

/// Is there an output paying at least `min_lovelace` to this verification key?
fn paid_to(
  outputs: List<Output>,
  who: VerificationKeyHash,
  min_lovelace: Int,
) -> Bool {
  list.any(
    outputs,
    fn(o) {
      o.address.payment_credential == VerificationKey(who) && ada(o.value) >= min_lovelace
    },
  )
}

/// The tx mints (qty = 1) or burns (qty = -1) exactly the ref + user pair for
/// `body` under `policy`, and nothing else at all. Compared as raw data in
/// one equality: no walk through the mint map. The ref label (000643b0) sorts
/// before the user label (000de140), so the expected pairs are already in the
/// ledger's canonical order.
fn mints_exactly(
  self: Transaction,
  policy: PolicyId,
  body: ByteArray,
  qty: Int,
) -> Bool {
  let mint: Data = self.mint
  let expected: Pairs<PolicyId, Pairs<ByteArray, Int>> = [
    Pair(
      policy,
      [Pair(ref_asset_name(body), qty), Pair(user_asset_name(body), qty)],
    ),
  ]
  let expected: Data = expected
  mint == expected
}

// --- Batch Collect (Withdraw-Zero Trick) -----------------------------------

/// Spend side of a batched charge: just confirm the withdraw-zero validator
/// runs this tx (it does the real work once for every vault).
pub fn withdraw_present(self: Transaction, policy: PolicyId) -> Bool {
  let own = Script(policy)
  list.any(self.withdrawals, fn(w) { w.1st == own })
}

/// Withdraw side: validate EVERY vault being charged in this tx exactly once.
///
/// Continuing outputs must come first in the output list, in the same order
/// as the vault inputs (the ledger sorts inputs by output reference; the
/// off-chain builder emits outputs in that order). One pass over the inputs
/// pairs each vault with the next output, so no output can satisfy two
/// vaults, and every charged vault must produce its own correctly-updated
/// output. Fees are summed and the provider must receive the full total from
/// the outputs after the vaults — closing the double-satisfaction hole.
pub fn check_batch_charge(self: Transaction, vault_hash: ScriptHash) -> Bool {
  let now = now_lower_bound(self)
  let (provider, total, rest) = batch_walk(
    self.inputs,
    self.outputs,
    Script(vault_hash),
    now,
    #"",
    0,
  )
  and {
    total > 0,
    signed_by(self, provider),
    paid_to(rest, provider, total),
  }
}

/// Walk the inputs once; for each vault input consume the next output as its
/// continuing output. Returns the shared provider, the summed fee and the
/// outputs left after the vaults.
fn batch_walk(
  inputs: List<Input>,
  outputs: List<Output>,
  own: Credential,
  now: Int,
  provider: VerificationKeyHash,
  total: Int,
) -> (VerificationKeyHash, Int, List<Output>) {
  when inputs is {
    [] -> (provider, total, outputs)
    [Input { output: vault_in, .. }, ..rest] ->
      if vault_in.address.payment_credential == own {
        expect [cont, ..outputs_left] = outputs
        expect InlineDatum(raw) = vault_in.datum
        let fs = raw_datum.fields(raw)
        let vault_provider = raw_datum.provider(fs)
        // Every vault in one batch belongs to the same provider.
        expect provider == #"" || provider == vault_provider
        let fee = charge_one(fs, vault_in, cont, now)
        batch_walk(rest, outputs_left, own, now, vault_provider, total + fee)
      } else {
        batch_walk(rest, outputs, own, now, provider, total)
      }
  }
}

/// Validate one charged vault and return its fee: deadline passed,
/// continuing output at the same address with +1 cycle and the deadline
/// rescheduled from execution time (no accumulation), exactly the tier fee
/// removed, member NFT kept. Shared by Charge and Batch Collect.
fn charge_one(fs: List<Data>, vault_in: Output, cont: Output, now: Int) -> Int {
  let cs = raw_datum.counters(fs)
  let paid = raw_datum.paid_cycles(cs)
  let fee = fee_for(paid + 1)
  expect and {
      now >= raw_datum.next_charge(cs),
      cont.address == vault_in.address,
      cont.reference_script == None,
      cont.datum == InlineDatum(raw_datum.charged(fs, paid, now)),
      ada(cont.value) == ada(vault_in.value) - fee,
      tokens_of(cont.value) == tokens_of(vault_in.value),
    }
  fee
}
