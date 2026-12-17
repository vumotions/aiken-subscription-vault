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
├── plutus.json                     # compiled blueprint (source of truth for hashes)
├── validators/
│   └── subscription_vault.ak       # one multi-purpose script: spend/mint/withdraw/publish
├── lib/
│   └── subscription_vault/
│       ├── types.ak                # datum/redeemer, tiers, fee table
│       └── validation.ak           # pure predicates, unit-tested (20 tests)
└── offchain/                       # Next.js + MeshJS app (portal) + CLI evidence scripts
    ├── app/, components/, lib/     # the subscriber portal (wallet connect, subscribe/top-up/cancel)
    └── scripts/                    # Node CLI harness used to generate the Preprod evidence below
```

## Why one multi-purpose script

The mint policy ID, the vault's payment credential, and the vault's stake
credential are all the **same script hash**. That single identity is what
lets the CIP-68 Reference NFT double as proof-of-vault-ownership, and it's
what makes the Batch Collect trick below possible at all.

## On-chain rules

| Action | Purpose | Who | Effect |
|---|---|---|---|
| Subscribe | `mint` | anyone | pays cycle 1 up front (10 ADA), mints the Reference+User NFT pair, locks the vault with `paid_cycles = 1`, schedules `next_charge = now + 10min` |
| TopUp | `spend` | anyone | adds ADA to the vault; datum and Reference NFT untouched |
| Charge | `spend` | provider only | only once `now >= next_charge`; removes exactly the tier-discounted fee, pays it to the provider, advances `paid_cycles` by 1, reschedules from *execution time* (so lateness never compounds — one Charge ever bills exactly one cycle, no matter how overdue) |
| Cancel | `spend` + `mint` (burn) | subscriber (User NFT holder) | burns both NFTs, refunds the remaining ADA |
| Batch Collect | `withdraw` + `spend`×N | provider only | charges N overdue vaults in one transaction — see below |
| *(registration)* | `publish` | anyone | lets the script's own stake credential be registered; carries no business rule, it only exists so Batch Collect's withdrawal has a credential to withdraw from at all (see below) |

Tiers read directly from the on-chain cycle count: **Bronze** (cycles 1–2, 10
ADA) → **Silver** (cycles 3–5, 9 ADA) → **Gold** (cycles 6+, 8 ADA).

### Batch Collect — the Withdraw-Zero Trick

A `withdraw` purpose runs **once** per transaction regardless of how many
script inputs it covers, so a 0-ADA withdrawal from the script's own reward
account is used as a single centralized checkpoint: each batched vault's
`spend` redeemer (`ChargeViaBatch`) does nothing but assert that withdrawal
is present, and the real work — matching every input to its continuing
output by `token_body`, summing every tier fee, and checking the provider is
paid the total — happens once inside `withdraw`. This closes the
double-satisfaction hole a naive per-input check would have, and it's why
Batch Collect's fee scales sub-linearly with the number of vaults charged
(see the ExUnits table below).

Conway-era ledger rules reject **any** withdrawal — even 0 ADA — from a stake
credential that isn't registered on-chain first
(`ConwayWithdrawalsMissingAccounts`). Registering a *script* credential runs
that script under the `publish` purpose, which is why the validator declares
one: without it, the credential has no valid witness path and Batch Collect
is structurally impossible. The handler always succeeds — registration moves
no funds and touches no vault state, so there's no invariant to enforce here;
the real checks stay in `spend` and `withdraw`.

## Known limitation: member numbering

`member_number` is supplied by whoever builds the Subscribe transaction and
is **not** enforced on-chain as a strictly-sequential counter (the assignment
references a Module 04-style global counter pattern for this). A fully
correct implementation would thread a singleton "next member number" UTxO
through every Subscribe transaction and have the validator assert it
increments by exactly one. This vault stores and displays the number
correctly, and the omission does not affect the correctness of any other
rule (fees, tiers, charges, cancellation, batch collect all key off
`token_body`, which *is* enforced unique), but a malicious or careless
Subscribe transaction could currently mint a vault with an arbitrary or
duplicate number. Documented here rather than silently left unimplemented.

## Local run

Prerequisites: [Aiken](https://aiken-lang.org) (`aikup`), Node 20+, `pnpm`.

```bash
# Contract
aiken check      # typecheck + run the 20 unit tests
aiken build      # compile validators/ -> plutus.json

# App (subscriber portal: wallet connect, Subscribe/TopUp/Cancel, live vault card)
cd offchain
pnpm install
pnpm dev         # http://localhost:3200 — needs a CIP-30 wallet (Eternl/Lace/...) funded on Preprod
```

The app reads the deployed script straight from `plutus.json` (see
`lib/blueprint.ts`) — no environment variables or API keys required; all
chain reads/writes go through Koios's free public Preprod endpoint.

### Evidence CLI (what actually produced the TxHashes below)

`offchain/scripts/*.cjs` is the Node harness used to drive every transaction
in the table below directly against Preprod, outside the browser. Each
script loads a 24-word mnemonic from `/tmp/vault-wallet-seed.txt` (one
wallet plays both subscriber and provider for the demo) and talks to the
same `lib/blueprint.ts`-derived addresses as the app:

```bash
cd offchain
node scripts/run-register-stake.cjs      # one-time: registers the script's stake credential
node scripts/run-subscribe.cjs <member> <salt>
node scripts/run-topup.cjs <member> <addLovelace>
node scripts/run-cancel.cjs <member>
node scripts/run-charge.cjs <member>
node scripts/run-batch.cjs <member> <member> <member>
```

## Preprod transaction evidence

Deployed script hash: `96d02c24fac612446a45a58521d7eac7ca6666b11437c9c12caaae7e`
Vault address: `addr_test1wztdqtpyltrpy3r2gkjc2gwhatru5enxky2r0jwp9j42ulsc5p5nq`

| # | Scenario | TxHash | Fee (ADA) | Mem | Steps |
|---|---|---|---|---|---|
| 1 | Subscribe | [`65e9d8e5…04d47e69f`](https://preprod.cardanoscan.io/transaction/65e9d8e59fb3dd7aa7b280713f7f7b67ca50d1f0da95f6517d154a904d47e69f) | 0.326073 | 166,972 | 51,504,348 |
| 2 | TopUp | [`1f033fe1…6250bc5f2…221`](https://preprod.cardanoscan.io/transaction/1f033fe11d3c81e4c29e1581b763f7f2758ffd0bd32418ec446250bc5f26f221) | 0.313849 | 122,818 | 42,399,849 |
| 3 | Cancel | [`c511cc6c…853041105`](https://preprod.cardanoscan.io/transaction/c511cc6c0a0a414e5fa3c0c04984e7ea4756739cea3cb1b5a448389853041105) | 0.311846 | 157,237 | 47,484,731 |
| 4 | Charge at deadline, Bronze → Silver tier upgrade (cycle 2 → 3) | [`cfe73dcd…1a04aa2ea66`](https://preprod.cardanoscan.io/transaction/cfe73dcdb59cf210e9f65f2ea347b7ea244658aee8183ca9db31c1a04aa2ea66) | 0.323511 | 197,775 | 68,813,059 |
| 5 | Overdue single charge (~10 min past deadline, still bills exactly one cycle) | [`62c88c26…42c4b10ff4bf2eb`](https://preprod.cardanoscan.io/transaction/62c88c26ad932e0960e30f4760a0f0ff9ba9d402aae07a43242c4b10ff4bf2eb) | 0.323439 | 196,873 | 68,540,677 |
| 6 | Batch Collect — exactly 3 overdue vaults charged in one tx | [`ead22e52…f946d44…85f6`](https://preprod.cardanoscan.io/transaction/ead22e526ce68d182dc95771d131ca55540b8e289f946d440eecf997131885f6) | 0.417890 | 1,028,949 | 368,457,739 |

Fee and ExUnits figures are decoded directly from each confirmed
transaction's on-chain CBOR (witness-set redeemers), not estimates — Batch
Collect's 3 spend redeemers total only ~162k mem / ~63M steps between them
(the per-vault check is cheap), with the `withdraw` redeemer carrying the
bulk of the cost (~867k mem / ~306M steps) since that's where every vault
in the batch is actually validated once, centrally.

## Status

Contract: 20/20 unit tests passing, all four purposes (`spend`/`mint`/
`withdraw`/`publish`) live and exercised on Preprod. App: wallet connect,
Subscribe/TopUp/Cancel wired to a live vault read; Batch Collect and the
provider side are CLI-only (not exposed in the portal UI).
