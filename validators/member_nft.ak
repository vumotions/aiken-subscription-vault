//// Web3 Subscription Vault — Member-NFT policy and batch check, Plutus V3.
////
//// Parameterised by the vault script's hash, so it knows where vaults live.
//// One script, three purposes (its hash is both the policy id and the stake
//// credential the batch withdraws from):
////   * `mint`     Subscribe mints the CIP-68 pair, Cancel burns it
////   * `withdraw` the Withdraw-Zero central check for Batch Collect
////   * `publish`  lets the stake credential be registered at all
////
//// Conway-era registration requirement: withdrawing from a stake credential
//// — even the 0-lovelace withdrawal the Withdraw-Zero Trick relies on — now
//// requires that credential to be registered on-chain first
//// (`ConwayWithdrawalsMissingAccounts` otherwise, confirmed live on Preprod).
//// Registering a SCRIPT credential runs this script under the `Publish`
//// purpose, which has no entry point unless declared — hence that handler.
//// Only a registration certificate is accepted: it moves no vault funds, and
//// refusing every other certificate stops anyone from deregistering the
//// credential (taking its deposit and breaking Batch Collect).

use aiken/crypto.{ScriptHash}
use cardano/address.{Credential}
use cardano/assets.{PolicyId}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{Transaction}
use subscription_vault/types.{BatchRedeemer, BurnPair, MintRedeemer, Subscribe}
use subscription_vault/validation.{
  check_batch_charge, check_burn, check_subscribe,
}

validator member_nft(vault_hash: ScriptHash) {
  mint(redeemer: MintRedeemer, policy_id: PolicyId, self: Transaction) {
    when redeemer is {
      Subscribe { seed } -> check_subscribe(self, policy_id, vault_hash, seed)
      BurnPair { body } -> check_burn(self, policy_id, body)
    }
  }

  // Withdraw-Zero validator: a 0-lovelace withdrawal from this script's
  // stake credential triggers one central validation of all batched charges.
  withdraw(_redeemer: BatchRedeemer, _account: Credential, self: Transaction) {
    check_batch_charge(self, vault_hash)
  }

  // Only registration: deregistering would hand anyone the deposit and stop
  // every Batch Collect; delegation or voting has no business here at all.
  publish(_redeemer: Data, certificate: Certificate, _self: Transaction) {
    when certificate is {
      RegisterCredential { .. } -> True
      _ -> False
    }
  }

  else(_) {
    fail
  }
}
