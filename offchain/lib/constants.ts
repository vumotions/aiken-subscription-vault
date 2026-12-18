// Protocol constants — mirror lib/subscription_vault/types.ak exactly.

export const NETWORK = "preprod" as const;
export const NETWORK_ID = 0; // preprod/testnet

// CIP-67 asset-name labels for the CIP-68 member NFT pair.
export const CIP68_REF_LABEL = "000643b0"; // (100) reference token
export const CIP68_USER_LABEL = "000de140"; // (222) user token

// One billing cycle = 10 minutes (ms). Base fee = 10 ADA (lovelace).
export const CYCLE_INTERVAL_MS = 600_000;
export const BASE_FEE_LOVELACE = 10_000_000;

export type Tier = "Bronze" | "Silver" | "Gold";

export function tierOf(paidCycles: number): Tier {
  if (paidCycles >= 6) return "Gold";
  if (paidCycles >= 3) return "Silver";
  return "Bronze";
}

/** Fee (lovelace) owed for the next cycle given cycles paid so far. */
export function feeFor(paidCycles: number): number {
  switch (tierOf(paidCycles)) {
    case "Gold":
      return 8_000_000;
    case "Silver":
      return 9_000_000;
    default:
      return BASE_FEE_LOVELACE;
  }
}

/** The validator removes exactly the fee, and the continuing vault output
 *  (Reference NFT + inline datum) must still clear Cardano's min-UTxO —
 *  ~1.57 ADA for this output; 2 ADA keeps a margin. */
export const VAULT_MIN_LOVELACE = 2_000_000;

/** Can the next cycle actually be collected from this balance? */
export function canCollect(balanceLovelace: number, paidCycles: number): boolean {
  return balanceLovelace - feeFor(paidCycles + 1) >= VAULT_MIN_LOVELACE;
}

export const refAssetName = (body: string) => CIP68_REF_LABEL + body;
export const userAssetName = (body: string) => CIP68_USER_LABEL + body;
