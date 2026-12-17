//// Shared on-chain types for the Web3 Subscription Vault.
//// Datum/redeemer shapes are the source of truth for both the validators
//// and the MeshJS off-chain code, so keep field order stable once locked.

use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{PolicyId}

/// Membership tier, derived from how many cycles have been paid.
///   Bronze: 1–2 paid cycles  -> 10 ADA  (0% discount)
///   Silver: 3–5 paid cycles  ->  9 ADA  (10% discount)
///   Gold:   6+  paid cycles   ->  8 ADA  (20% discount)
pub type Tier {
  Bronze
  Silver
  Gold
}

/// Datum carried by every vault UTxO.
pub type VaultDatum {
  /// Provider pubkey hash — the only party allowed to `Charge`.
  provider: VerificationKeyHash,
  /// Subscriber pubkey hash — holds the User NFT, the only party allowed to `Cancel`.
  subscriber: VerificationKeyHash,
  /// Policy id of the paired Member NFTs (Reference #100 + User #222).
  member_policy: PolicyId,
  /// Unique membership number minted at subscribe time.
  member_number: Int,
  /// Number of fully paid billing cycles so far (drives the tier).
  paid_cycles: Int,
  /// POSIX time (milliseconds) at/after which the next `Charge` is allowed.
  next_charge: Int,
}

/// Redeemer for spending a vault UTxO.
pub type SpendRedeemer {
  /// Anyone tops the vault up with more ADA; datum unchanged.
  TopUp
  /// Provider pulls exactly one cycle's fee once the deadline has passed.
  Charge
  /// Subscriber cancels; both NFTs are burned and remaining ADA refunded.
  Cancel
}

/// Redeemer for the Member-NFT minting policy.
pub type MintRedeemer {
  /// Mint the Reference + User NFT pair for a new subscription.
  Subscribe
  /// Burn the Reference + User NFT pair on cancellation.
  BurnPair
}

/// One billing cycle, in milliseconds (spec: 10 minutes on Preprod).
pub const cycle_interval_ms: Int = 600_000

/// Base fee for one cycle, in lovelace (10 ADA).
pub const base_fee_lovelace: Int = 10_000_000

/// Resolve the tier for a given number of already-paid cycles.
pub fn tier_of(paid_cycles: Int) -> Tier {
  if paid_cycles >= 6 {
    Gold
  } else if paid_cycles >= 3 {
    Silver
  } else {
    Bronze
  }
}

/// Fee (lovelace) owed for the *next* cycle given cycles paid so far.
pub fn fee_for(paid_cycles: Int) -> Int {
  when tier_of(paid_cycles) is {
    Bronze -> base_fee_lovelace
    // 10% off -> 9 ADA
    Silver -> 9_000_000
    // 20% off -> 8 ADA
    Gold -> 8_000_000
  }
}

test tier_boundaries() {
  tier_of(1) == Bronze && tier_of(2) == Bronze && tier_of(3) == Silver && tier_of(
    5,
  ) == Silver && tier_of(6) == Gold && tier_of(99) == Gold
}

test fee_table() {
  fee_for(1) == 10_000_000 && fee_for(3) == 9_000_000 && fee_for(6) == 8_000_000
}
