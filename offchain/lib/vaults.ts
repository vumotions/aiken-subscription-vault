// On-chain READ layer: fetch + decode subscription vault UTxOs from Blockfrost.

import type { UTxO } from "@meshsdk/core";
import { getProvider } from "./provider";
import { VAULT_ADDRESS, POLICY_ID } from "./blueprint";
import { parseVaultDatum, type VaultDatum } from "./datum";
import { refAssetName, tierOf, type Tier } from "./constants";

export type Vault = {
  utxo: UTxO;
  datum: VaultDatum;
  memberNumber: number;
  paidCycles: number;
  tier: Tier;
  balanceLovelace: number;
  nextChargeMs: number;
  tokenBody: string;
};

/**
 * Read every live vault UTxO at the script address and decode its datum.
 * A UTxO counts as a vault only if it carries an inline datum that parses AND
 * actually holds its Reference NFT (POLICY_ID + ref asset name). Anything else
 * is skipped. Returns [] (never throws) when the Blockfrost key is missing or
 * the fetch fails, so the UI degrades to the demo/empty state.
 */
export async function fetchVaults(): Promise<Vault[]> {
  if (!process.env.NEXT_PUBLIC_BLOCKFROST_PROJECT_ID) return [];

  let utxos: UTxO[];
  try {
    utxos = await getProvider().fetchAddressUTxOs(VAULT_ADDRESS);
  } catch {
    return [];
  }

  const vaults: Vault[] = [];
  for (const utxo of utxos) {
    const cbor = utxo.output.plutusData;
    if (!cbor) continue;

    let datum: VaultDatum;
    try {
      datum = parseVaultDatum(cbor);
    } catch {
      continue;
    }

    // Asset unit = policyId ++ assetNameHex, no separator (CIP-68 ref token).
    const refUnit = POLICY_ID + refAssetName(datum.tokenBody);
    const hasRef = utxo.output.amount.some(
      (a) => a.unit === refUnit && Number(a.quantity) >= 1,
    );
    if (!hasRef) continue;

    const lovelace = utxo.output.amount.find((a) => a.unit === "lovelace");
    vaults.push({
      utxo,
      datum,
      memberNumber: datum.memberNumber,
      paidCycles: datum.paidCycles,
      tier: tierOf(datum.paidCycles),
      balanceLovelace: Number(lovelace?.quantity ?? 0),
      nextChargeMs: datum.nextCharge,
      tokenBody: datum.tokenBody,
    });
  }
  return vaults;
}

export function vaultByMember(
  vaults: Vault[],
  memberNumber: number,
): Vault | undefined {
  return vaults.find((v) => v.memberNumber === memberNumber);
}
