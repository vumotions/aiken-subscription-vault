#!/usr/bin/env bash
# Builds both validators and applies the one parameter between them, writing
# the ready-to-use blueprint to plutus.json and offchain/plutus.json.
#
# member_nft is parameterised by the vault script's hash (it must know where
# vaults live); the vault script has no parameters. So: build, read the vault
# hash, apply it to member_nft as a CBOR byte string (0x58 0x1c = 28 bytes).
set -euo pipefail
cd "$(dirname "$0")/.."

aiken build
vault_hash=$(jq -r '.validators[] | select(.title == "vault.vault.spend") | .hash' plutus.json)
aiken blueprint apply -m member_nft -v member_nft "581c${vault_hash}" -o plutus.json
cp plutus.json offchain/plutus.json

jq -r '.validators[] | "\(.title)  \(.hash)  \(.compiledCode | length / 2) bytes"' plutus.json
