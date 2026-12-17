//// Web3 Subscription Vault — on-chain validators (Plutus V3).
////
//// One multi-purpose script:
////   * `spend`  guards each vault UTxO (TopUp / Charge / Cancel)
////   * `mint`   is the Member-NFT policy (Subscribe pair mint / Cancel burn)
////
//// The handlers below are structured but their rule bodies are still stubs
//// (`todo`). Each stub documents the exact invariant it must enforce so the
//// logic can be filled in cycle by cycle without reshaping the validator.

use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use subscription_vault/types.{
  BurnPair, Cancel, Charge, MintRedeemer, SpendRedeemer, Subscribe, TopUp,
  VaultDatum,
}

validator subscription_vault {
  spend(
    datum: Option<VaultDatum>,
    redeemer: SpendRedeemer,
    _own_ref: OutputReference,
    _self: Transaction,
  ) {
    // A vault UTxO must always carry an inline VaultDatum.
    expect Some(_vault) = datum

    when redeemer is {
      // Anyone may add ADA; the continuing output must keep the datum intact.
      TopUp -> validate_topup()
      // Provider-only, deadline-gated, single-cycle fee pull with tier discount.
      Charge -> validate_charge()
      // User-NFT holder refunds remaining ADA and burns the NFT pair.
      Cancel -> validate_cancel()
    }
  }

  mint(redeemer: MintRedeemer, _policy_id: PolicyId, _self: Transaction) {
    when redeemer is {
      // Mint exactly the Reference(#100) + User(#222) pair for a fresh vault.
      Subscribe -> validate_subscribe()
      // Burn exactly that pair; only valid alongside a Cancel spend.
      BurnPair -> validate_burn()
    }
  }
}

// ---------------------------------------------------------------------------
// Rule stubs — fill these in. Each returns whether the spend/mint is allowed.
// ---------------------------------------------------------------------------

/// TopUp: datum unchanged, Reference NFT stays in the vault, value only grows.
fn validate_topup() -> Bool {
  todo @"TopUp: assert continuing output keeps datum + Reference NFT, value >= input"
}

/// Charge: signed by provider; now >= next_charge; paid_cycles += 1;
/// deduct fee_for(paid_cycles) to provider; next_charge bumped by one interval.
fn validate_charge() -> Bool {
  todo @"Charge: provider sig, deadline passed, +1 cycle, tier fee out, deadline rescheduled"
}

/// Cancel: signed by subscriber; both NFTs burned; remaining ADA to canceller.
fn validate_cancel() -> Bool {
  todo @"Cancel: subscriber sig, pair burned in same tx, remaining value refunded"
}

/// Subscribe: mint Reference(#100)+User(#222), first cycle paid to provider,
/// initial datum has paid_cycles = 1 and next_charge = now + interval.
fn validate_subscribe() -> Bool {
  todo @"Subscribe: mint exactly the numbered pair, lock vault with initial datum, pay cycle 1"
}

/// BurnPair: exactly the Reference+User pair of one membership is burned.
fn validate_burn() -> Bool {
  todo @"BurnPair: assert the two member tokens are burned (-1 each) and nothing else minted"
}
