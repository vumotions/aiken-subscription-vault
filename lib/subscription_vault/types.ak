//// Shared on-chain types for the Web3 Subscription Vault.
//// Datum/redeemer shapes are the source of truth for both the validators
//// and the MeshJS off-chain code, so keep field order stable once locked.

use aiken/crypto.{VerificationKeyHash}
use aiken/primitive/bytearray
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
  /// Policy id of the paired Member NFTs (== this script's own hash).
  policy: PolicyId,
  /// Shared CIP-68 token body; ref name = label(100) ++ body, user = label(222) ++ body.
  token_body: ByteArray,
  /// Unique membership number minted at subscribe time (display / metadata).
  member_number: Int,
  /// Number of fully paid billing cycles so far (drives the tier).
  paid_cycles: Int,
  /// POSIX time (milliseconds) at/after which the next `Charge` is allowed.
  next_charge: Int,
}

/// CIP-67 asset-name label for the CIP-68 reference token (100).
pub const cip68_ref_label: ByteArray = #"000643b0"

/// CIP-67 asset-name label for the CIP-68 user token (222).
pub const cip68_user_label: ByteArray = #"000de140"

/// Full asset name of the Reference NFT (held in the vault, carries metadata).
pub fn ref_asset_name(body: ByteArray) -> ByteArray {
  bytearray.concat(cip68_ref_label, body)
}

/// Full asset name of the User NFT (held by the subscriber).
pub fn user_asset_name(body: ByteArray) -> ByteArray {
  bytearray.concat(cip68_user_label, body)
}

/// Redeemer for spending a vault UTxO.
pub type SpendRedeemer {
  /// Anyone tops the vault up with more ADA; datum unchanged.
  TopUp
  /// Provider pulls exactly one cycle's fee once the deadline has passed.
  Charge
  /// Batch mode: this vault is charged inside a Batch Collect; the spend only
  /// checks that the withdraw-zero validator runs (which validates every vault
  /// once — the "Withdraw-Zero Trick"), avoiding redundant per-input work.
  ChargeViaBatch
  /// Subscriber cancels; both NFTs are burned and remaining ADA refunded.
  Cancel
}

/// Redeemer for the withdraw-zero stake script used by Batch Collect.
pub type BatchRedeemer {
  Collect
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
