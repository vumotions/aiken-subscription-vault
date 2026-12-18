//// Web3 Subscription Vault — the vault (spend) validator, Plutus V3.
////
//// Guards each vault UTxO: TopUp, Charge, ChargeViaBatch and Cancel.
////
//// The contract is split into two scripts so that every transaction pays the
//// reference-script fee only for the code it actually runs (the ledger
//// charges per byte of every referenced script):
////   * this vault script  — TopUp and Charge reference only this one;
////   * `member_nft`       — the Member-NFT policy (Subscribe / burn) and the
////                          Withdraw-Zero batch check.
//// The vault never needs the policy as a parameter: each vault datum names
//// its `policy`, and Subscribe (in `member_nft`) only accepts a datum whose
//// `policy` is the minting policy itself.

use cardano/transaction.{OutputReference, Transaction}
use subscription_vault/raw_datum
use subscription_vault/types.{
  Cancel, Charge, ChargeViaBatch, SpendRedeemer, TopUp,
}
use subscription_vault/validation.{
  check_cancel, check_charge, check_topup, own_input, single_vault_output,
  withdraw_present,
}

validator vault {
  spend(
    datum: Option<Data>,
    redeemer: SpendRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    // A vault UTxO must always carry an inline datum. Each branch decodes
    // only what its rule reads: TopUp compares raw data, Batch reads one field.
    expect Some(raw) = datum

    when redeemer is {
      TopUp -> {
        let vault_in = own_input(self, own_ref)
        check_topup(vault_in, single_vault_output(self, vault_in.address))
      }
      Charge -> {
        let vault_in = own_input(self, own_ref)
        check_charge(
          self,
          raw,
          vault_in,
          single_vault_output(self, vault_in.address),
        )
      }
      // The Withdraw-Zero handler of this vault's own Member-NFT policy
      // validates every vault of the batch in one pass.
      ChargeViaBatch ->
        withdraw_present(self, raw_datum.policy(raw_datum.fields(raw)))
      Cancel -> check_cancel(self, raw)
    }
  }

  else(_) {
    fail
  }
}
