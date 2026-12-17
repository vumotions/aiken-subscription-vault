//// Web3 Subscription Vault — on-chain validators (Plutus V3).
////
//// One multi-purpose script:
////   * `spend`  guards each vault UTxO (TopUp / Charge / Cancel)
////   * `mint`   is the Member-NFT policy (Subscribe pair mint / Cancel burn)
////
//// For this multi-purpose validator the mint policy id equals the script hash,
//// which also equals the payment credential of the vault address. So a vault's
//// `datum.policy` is the same hash that guards it.

use cardano/address.{Credential, Script}
use cardano/assets.{PolicyId}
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
}
