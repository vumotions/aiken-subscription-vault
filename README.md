# Web3 Subscription Vault

Final assessment for **Building with Aiken** (Cardano2VN). A decentralized
subscription protocol on **Cardano Preprod** using a pull-payment model with
dynamic CIP-68 membership NFTs.

Stack: **Aiken (Plutus V3)** · **MeshJS** · **Next.js**.

## Structure

```
.
├── aiken.toml
├── validators/
│   └── subscription_vault.ak   # spend (TopUp/Charge/Cancel) + mint (Subscribe/BurnPair)
├── lib/
│   └── subscription_vault/
│       └── types.ak            # datum/redeemer, tiers, fee table (source of truth)
└── offchain/                   # Next.js + MeshJS app (subscriber portal + provider dashboard)
```

## On-chain rules (summary)

| Action    | Who            | Effect |
|-----------|----------------|--------|
| Subscribe | anyone         | pay cycle 1 (10 ADA), mint Reference `#100` + User `#222`, next charge in 10 min |
| TopUp     | anyone         | add ADA, datum unchanged |
| Charge    | provider only  | at/after deadline, +1 cycle, deduct tier fee, reschedule +10 min |
| Cancel    | User NFT holder| burn both NFTs, refund remaining ADA |

Tiers: Bronze 1–2 → 10 ADA · Silver 3–5 → 9 ADA · Gold 6+ → 8 ADA.
Bonus: **Batch Collect** (Withdraw-Zero Trick).

## Develop

```bash
aiken check     # typecheck + run unit tests
aiken build     # compile to plutus.json

cd offchain && pnpm install && pnpm dev
```

## Preprod transaction evidence

> To be filled before submission (6 required tx hashes).

| # | Scenario | TxHash |
|---|----------|--------|
| 1 | Subscribe (initial) | _pending_ |
| 2 | TopUp | _pending_ |
| 3 | Cancel | _pending_ |
| 4 | Charge at exact deadline (tier upgrade) | _pending_ |
| 5 | Overdue single charge | _pending_ |
| 6 | Batch Collect (exactly 3 subscriptions) | _pending_ |

## Status

Skeleton: datum/redeemer + validator structure + tier/fee logic (unit-tested).
Validation bodies (`validate_*`) are stubbed — implemented cycle by cycle next.
