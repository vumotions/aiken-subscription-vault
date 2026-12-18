# Web3 Subscription Vault

Final assessment for **Building with Aiken** (Cardano2VN). A decentralized,
pull-payment subscription protocol on **Cardano Preprod**, backed by dynamic
CIP-68 membership NFTs and a tiered fee schedule that drops the longer a
member stays subscribed.

Stack: **Aiken (Plutus V3)** · **MeshJS v2** · **Next.js** · **Koios**.

## Structure

```
.
├── aiken.toml
├── plutus.json                     # compiled blueprint, member_nft parameter applied
├── scripts/build-contracts.sh      # aiken build + apply the vault hash to member_nft
├── validators/
│   ├── vault.ak                    # spend: TopUp / Charge / ChargeViaBatch / Cancel
│   └── member_nft.ak               # mint (Subscribe / burn) + withdraw (Batch Collect) + publish
├── lib/
│   └── subscription_vault/
│       ├── types.ak                # datum/redeemer, tiers, fee table
│       ├── raw_datum.ak            # field-level datum access without a full decode
│       ├── validation.ak           # pure predicates
│       └── vault_test.ak           # 33 unit tests (happy paths + attacks)
└── offchain/                       # Next.js + MeshJS app (portal + provider console) + CLI
    ├── app/, components/, lib/     # lib/tx.ts builds every transaction
    └── scripts/vault-cli.ts        # `pnpm vault …`: drives lib/tx.ts on Preprod
```

## Two scripts, split by what each transaction runs

| Script | Purposes | Its hash is |
|---|---|---|
| `vault` | `spend` | the vault address |
| `member_nft(vault_hash)` | `mint`, `withdraw`, `publish` | the Member-NFT policy id **and** the stake credential Batch Collect withdraws from |

Both are published once as **reference scripts**. Every fee pays for the bytes
of each script a transaction references, so the split is a fee decision:
TopUp and Charge reference only `vault` (1.4 KB) and never pay for the policy.
Subscribe references only `member_nft`. Cancel and Batch Collect run both.

The vault needs no parameter: each vault datum names its `policy`, and
Subscribe only accepts a datum whose `policy` is the minting policy itself.
`member_nft` takes the vault hash as a parameter so it knows where vaults live.

## On-chain rules

| Action | Purpose | Who | Effect |
|---|---|---|---|
| Subscribe | `member_nft.mint` | anyone | pays cycle 1 up front (10 ADA), mints the Reference+User NFT pair, locks the vault with `paid_cycles = 1`, schedules `next_charge = now + 10min`. The token body is derived from an input the tx spends (`blake2b_256(index ++ tx_id)`, first 16 bytes), so no two memberships can share NFT names |
| TopUp | `vault.spend` | anyone | adds at least 1 ADA to the vault; datum and tokens untouched, no token or reference script can be slipped in |
| Charge | `vault.spend` | provider only | only once `now >= next_charge`; removes exactly the tier-discounted fee, pays it to the provider, advances `paid_cycles` by 1, reschedules from *execution time* (so lateness never compounds — one Charge ever bills exactly one cycle, no matter how overdue). "Now" is the validity range's lower bound, and the range may be at most 5 minutes wide, so a Charge cannot be backdated to bill missed cycles back to back |
| Cancel | `vault.spend` + `member_nft.mint` (burn) | subscriber (User NFT holder) | burns both NFTs, refunds the remaining ADA |
| Batch Collect | `member_nft.withdraw` + `vault.spend`×N | provider only | charges N overdue vaults in one transaction — see below |
| *(registration)* | `member_nft.publish` | anyone | accepts only a **registration** certificate for the policy's stake credential (deregistering would hand anyone the deposit and stop Batch Collect); carries no business rule, it only exists so Batch Collect's withdrawal has a credential to withdraw from at all (see below) |

Tiers read directly from the on-chain cycle count: **Bronze** (cycles 1–2, 10
ADA) → **Silver** (cycles 3–5, 9 ADA) → **Gold** (cycles 6+, 8 ADA).

### Batch Collect — the Withdraw-Zero Trick

A `withdraw` purpose runs **once** per transaction regardless of how many
script inputs it covers, so a 0-ADA withdrawal from `member_nft`'s reward
account is used as a single centralized checkpoint: each batched vault's
`spend` redeemer (`ChargeViaBatch`) only asserts that withdrawal is present,
and the real work happens once inside `withdraw`. It walks the inputs a
single time and pairs each vault with the output at the same position (the
builder emits the continuing outputs first, in the ledger's input order), so
no output can satisfy two vaults: the double-satisfaction hole a naive
per-input check would have is closed, and the cost is linear in the batch.
It sums every tier fee and checks the provider is paid the total from the
outputs after the vaults.

Conway-era ledger rules reject **any** withdrawal — even 0 ADA — from a stake
credential that isn't registered on-chain first
(`ConwayWithdrawalsMissingAccounts`). Registering a *script* credential runs
that script under the `publish` purpose, which is why `member_nft` declares
one: without it, the credential has no valid witness path and Batch Collect
is structurally impossible. The handler always succeeds — registration moves
no funds and touches no vault state, so there's no invariant to enforce here;
the real checks stay in `spend`, `mint` and `withdraw`.

## Known limitation: member numbering

`member_number` is supplied by whoever builds the Subscribe transaction and
is **not** enforced on-chain as a strictly-sequential counter (the assignment
references a Module 04-style global counter pattern for this). A fully
correct implementation would thread a singleton "next member number" UTxO
through every Subscribe transaction and have the validator assert it
increments by exactly one. This vault stores and displays the number
correctly, and the omission does not affect the correctness of any other
rule (fees, tiers, charges, cancellation and batch collect key off the
vault UTxO and its `token_body`, which *is* enforced unique), but a malicious or careless
Subscribe transaction could currently mint a vault with an arbitrary or
duplicate number. Documented here rather than silently left unimplemented.

## Local run

Prerequisites: [Aiken](https://aiken-lang.org) (`aikup`), `jq`, Node 20+, `pnpm`.

```bash
# Contract
aiken check                    # typecheck + run the 33 unit tests
./scripts/build-contracts.sh   # aiken build, apply the vault hash to member_nft,
                               # write plutus.json and offchain/plutus.json

# App (member portal + provider console)
cd offchain
pnpm install
pnpm dev         # http://localhost:3200 — needs a CIP-30 wallet (Eternl/Lace/...) funded on Preprod
```

The app reads the deployed scripts straight from `plutus.json` (see
`lib/blueprint.ts`) — no environment variables or API keys required; all
chain reads/writes go through Koios's free public Preprod endpoint.

### CLI (what produced the TxHashes below)

`pnpm vault` drives the same `lib/tx.ts` builders the web app uses, so every
evidence transaction is exactly what a user would sign. Wallets come from two
mnemonic files:

```bash
cd offchain
export VAULT_PROVIDER_SEED=/path/to/provider-mnemonic.txt
export VAULT_SUBSCRIBER_SEED=/path/to/subscriber-mnemonic.txt
pnpm vault deploy-refs                # one-time: publish both reference scripts
pnpm vault register-stake             # one-time: register member_nft's stake credential
pnpm vault subscribe [count]
pnpm vault topup <member> <lovelace>
pnpm vault charge <member>
pnpm vault batch [max]                # Batch Collect every due vault
pnpm vault cancel <member>
pnpm vault list
```

## Fee optimisation

Every Cardano fee is `155,381 lovelace` (fixed) + `44 / tx byte` +
`15 / referenced-script byte` + the script budget actually declared. The
fixed part is untouchable; everything above it was cut, measured on Preprod
against the first version of this contract (same actions, same network):

| Action | Before (ADA) | Now (ADA) | Above the 0.155 floor |
|---|---|---|---|
| Subscribe | 0.326073 | 0.239766 | −51% |
| TopUp | 0.313849 | 0.226370 | −55% |
| Charge | 0.323511 | 0.225644 | −58% |
| Cancel | 0.311846 | 0.256046 | −36% |
| Batch Collect ×3 | 0.417890 | 0.303130 (0.101 per vault) | −44% |

What moved the numbers, largest first:

1. **Reference scripts.** Scripts used to ride inside every transaction
   (2.7 KB at 44 lovelace/byte). They are now published once
   (`pnpm vault deploy-refs`) to datum-less UTxOs the vault can never spend,
   and each transaction points at them (15 lovelace/byte). A TopUp went from
   3,370 bytes to under 1 KB.
2. **Two scripts instead of one.** A transaction pays for the bytes of every
   script it references, so TopUp and Charge reference only the 1.5 KB vault
   script and never pay for the policy (see "Two scripts" above).
3. **Leaner validators.** Spend paths read just the datum fields they need
   instead of decoding all seven; continuing outputs are checked by comparing
   raw data (datum, non-ADA value, whole mint) in single equalities; Batch
   Collect pairs vaults with outputs in one pass instead of searching every
   output per vault. Batch Collect×3 fell from 1,028,949 to 341,914 mem (−67%), Charge from 197,775 to 141,169 (−29%).
4. **Measured, not guessed, budgets.** Mesh's Koios evaluator dropped the
   Withdraw-Zero redeemer (Ogmios names its purpose `withdraw`, Mesh expects
   `REWARD`), so Batch Collect used to declare a fixed, padded budget — and
   pays for what it declares. `lib/provider.ts` maps the tag, so every
   transaction now declares exactly what its scripts use.
5. **One output fewer on Subscribe.** The User NFT lands in the subscriber's
   change output instead of an output of its own.

The figures are from a test wallet that held several member NFTs, which
travel in its change output; a member holding one NFT pays slightly less.

## Preprod transaction evidence

Vault script: `6f1496a473dfc0aa17ded39fa873980b1599a59ef0fb1fbdbcca0595`
Member-NFT policy: `a482a5500a7a7ccec1b49a7f8bb0792e6be8d05f37e842cd3187d02c`
Vault address: `addr_test1wph3f94yw00up2shmmfel2rnnq93txd9nmc0k8aahn9qt9g9zu9hy`
Reference scripts: [`318076d0…2d8bc4c7`](https://preprod.cardanoscan.io/transaction/318076d0097576003f0954bb01cfaa172c9a2a3aea82e15e09aa89d12d8bc4c7) (#0 vault, #1 member_nft)

| # | Scenario | TxHash | Fee (ADA) | Size (B) | Mem | Steps |
|---|---|---|---|---|---|---|
| 1 | Register member_nft stake credential (`publish`) | [`0c5ccf9e…b33c0b68`](https://preprod.cardanoscan.io/transaction/0c5ccf9e5856cd3b13371c1d8c540c0fd0dec7bf0244c7e0530ffb03b33c0b68) | 0.210093 | 479 | 19,185 | 4,917,428 |
| 2 | Subscribe | [`b3032be5…6d79b83d`](https://preprod.cardanoscan.io/transaction/b3032be55d342fe9da92a3bd2a300c00dc97865721173e2bb3876ec26d79b83d) | 0.239766 | 907 | 142,776 | 56,366,573 |
| 3 | TopUp (+5 ADA) | [`45e49ffe…f57397c1`](https://preprod.cardanoscan.io/transaction/45e49ffe6b76a8d7a483553c85d892ad88cc49f3aca611ffea85f776f57397c1) | 0.226370 | 936 | 72,320 | 34,080,975 |
| 4 | Charge at deadline | [`c9aa7b28…2d5b3521`](https://preprod.cardanoscan.io/transaction/c9aa7b283ca501dd636275981c5bdc8f501017946c1d99a01f7d47682d5b3521) | 0.225644 | 782 | 141,169 | 62,897,260 |
| 5 | Batch Collect — 3 vaults in one tx | [`1a897120…400e6a78`](https://preprod.cardanoscan.io/transaction/1a897120cb4076242515394086ce2df3f3aea781e1a38d4203bd6f3e400e6a78) | 0.303130 | 1,422 | 341,914 | 140,745,465 |
| 6 | Cancel (burn pair, refund) | [`9ab02bcd…d1481971`](https://preprod.cardanoscan.io/transaction/9ab02bcd71d02eab6a0bd1a153c60d7798836b03ab647dfe9ac0df01d1481971) | 0.256046 | 851 | 96,921 | 32,235,484 |

Batch Collect's three `spend` redeemers cost 33,755 mem each; the single
`withdraw` redeemer that validates all three costs 240,649 mem. A Charge
submitted before `next_charge` was rejected by the script during evaluation
(not submitted), as was every attack in the unit tests.

Before-figures come from the first deployment
(script `96d02c24…`), e.g. Subscribe [`65e9d8e5…4d47e69f`](https://preprod.cardanoscan.io/transaction/65e9d8e59fb3dd7aa7b280713f7f7b67ca50d1f0da95f6517d154a904d47e69f),
TopUp [`1f033fe1…5f26f221`](https://preprod.cardanoscan.io/transaction/1f033fe11d3c81e4c29e1581b763f7f2758ffd0bd32418ec446250bc5f26f221),
Charge [`cfe73dcd…4aa2ea66`](https://preprod.cardanoscan.io/transaction/cfe73dcdb59cf210e9f65f2ea347b7ea244658aee8183ca9db31c1a04aa2ea66),
Cancel [`c511cc6c…53041105`](https://preprod.cardanoscan.io/transaction/c511cc6c0a0a414e5fa3c0c04984e7ea4756739cea3cb1b5a448389853041105),
Batch ×3 [`ead22e52…131885f6`](https://preprod.cardanoscan.io/transaction/ead22e526ce68d182dc95771d131ca55540b8e289f946d440eecf997131885f6).

## Status

Contract: 33/33 unit tests passing; both scripts and all four purposes
(`spend`/`mint`/`withdraw`/`publish`) live and exercised on Preprod. App:
member portal (wallet connect, Subscribe/TopUp/Cancel, live vault card) and
provider console (Charge, Batch Collect) at https://offchain.vercel.app.
