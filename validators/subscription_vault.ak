//// Web3 Subscription Vault — on-chain validators (Plutus V3).
////
//// One multi-purpose script:
////   * `spend`    guards each vault UTxO (TopUp / Charge / Cancel)
////   * `mint`     is the Member-NFT policy (Subscribe pair mint / Cancel burn)
////   * `withdraw` the Withdraw-Zero central check for Batch Collect
////   * `publish`  lets the script's own stake credential be registered
////
//// For this multi-purpose validator the mint policy id equals the script hash,
//// which also equals the payment credential of the vault address. So a vault's
//// `datum.policy` is the same hash that guards it.
////
//// Conway-era registration requirement: withdrawing from a stake credential
//// — even the 0-lovelace withdrawal the Withdraw-Zero Trick relies on — now
//// requires that credential to be registered on-chain first
//// (`ConwayWithdrawalsMissingAccounts` otherwise, confirmed live on Preprod).
//// Registering a SCRIPT credential runs this script under the `Publish`
//// purpose, which has no entry point unless declared — hence this handler.
//// Registration carries no business rule of its own (the real invariants are
//// enforced at `spend`/`withdraw` time), so it always succeeds; it exists
//// purely so the credential has a valid registration path at all.

use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
use cardano/certificate.{Certificate}
use cardano/transaction.{OutputReference, Transaction}
use subscription_vault/types.{
  BatchRedeemer, BurnPair, Cancel, Charge, ChargeViaBatch, MintRedeemer,
  SpendRedeemer, Subscribe, TopUp, VaultDatum,
}
use subscription_vault/validation.{
  check_batch_charge, check_burn, check_cancel, check_charge, check_subscribe,
  check_topup, own_input, single_vault_output, withdraw_present,
}

validator subscription_vault {
  spend(
    datum: Option<VaultDatum>,
    redeemer: SpendRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    // A vault UTxO must always carry an inline VaultDatum.
    expect Some(vault) = datum
    let vault_in = own_input(self, own_ref)

    when redeemer is {
      TopUp ->
        check_topup(vault, vault_in, single_vault_output(self, vault_in.address))
      Charge ->
        check_charge(
          self,
          vault,
          vault_in,
          single_vault_output(self, vault_in.address),
        )
      ChargeViaBatch -> withdraw_present(self, vault.policy)
      Cancel -> check_cancel(self, vault)
    }
  }

  mint(redeemer: MintRedeemer, policy_id: PolicyId, self: Transaction) {
    when redeemer is {
      Subscribe -> check_subscribe(self, policy_id)
      BurnPair -> check_burn(self, policy_id)
    }
  }

  // Withdraw-Zero validator: a 0-lovelace withdrawal from the script's own
  // stake credential triggers one central validation of all batched charges.
  withdraw(_redeemer: BatchRedeemer, account: Credential, self: Transaction) {
    expect Script(own) = account
    check_batch_charge(self, own)
  }

  // Lets the script's own stake credential be registered on-chain at all —
  // a prerequisite for the Withdraw-Zero Trick under Conway-era rules. No
  // invariant to check here: registration carries no funds and no vault
  // state; the real checks live in `spend` and `withdraw`.
  publish(_redeemer: Data, _certificate: Certificate, _self: Transaction) {
    True
  }
}
