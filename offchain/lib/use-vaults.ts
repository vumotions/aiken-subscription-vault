"use client";

// Live vault reads from Blockfrost: fetch UTxOs at the vault script address,
// parse their inline datums, and expose them to the UI.

import { useCallback, useEffect, useState } from "react";
import type { UTxO } from "@meshsdk/core";
import { getProvider } from "./provider";
import { VAULT_ADDRESS } from "./blueprint";
import { parseVaultDatum, type VaultDatum } from "./datum";
import { tierOf, type Tier } from "./constants";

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

async function fetchVaults(): Promise<Vault[]> {
  const provider = getProvider();
  const utxos = await provider.fetchAddressUTxOs(VAULT_ADDRESS);
  const vaults: Vault[] = [];
  for (const utxo of utxos) {
    const cbor = utxo.output.plutusData;
    if (!cbor) continue;
    try {
      const datum = parseVaultDatum(cbor);
      const lovelace = Number(
        utxo.output.amount.find((a) => a.unit === "lovelace")?.quantity ?? "0",
      );
      vaults.push({
        utxo,
        datum,
        memberNumber: datum.memberNumber,
        paidCycles: datum.paidCycles,
        tier: tierOf(datum.paidCycles),
        balanceLovelace: lovelace,
        nextChargeMs: datum.nextCharge,
        tokenBody: datum.tokenBody,
      });
    } catch {
      // Output at the script address without a VaultDatum — skip.
    }
  }
  return vaults;
}

/** All vaults currently locked at the script address. */
export function useVaults() {
  const [vaults, setVaults] = useState<Vault[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setVaults(await fetchVaults());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { vaults, loading, error, refetch };
}

/** The single vault owned by this subscriber (by datum.subscriber vkh), if any. */
export function useMyVault(subscriberVkh: string | null) {
  const { vaults, loading, error, refetch } = useVaults();
  const vault = subscriberVkh
    ? vaults.find((v) => v.datum.subscriber === subscriberVkh) ?? null
    : null;
  return { vault, loading, error, refetch };
}
