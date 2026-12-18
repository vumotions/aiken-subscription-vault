"use client";

// Live vault reads via Koios: fetch UTxOs at the vault script address,
// parse their inline datums, and expose them to the UI.

import { useCallback, useEffect, useState } from "react";
import type { UTxO } from "@meshsdk/core";
import type { VaultDatum } from "./datum";
import { VAULT_ADDRESS } from "./script-ids";
import { PROVIDER_ADDRESS, tierOf, type Tier } from "./constants";
import { pubKeyHashOf } from "./address";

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
  // Loaded on demand: both pull in Mesh, which must not block first paint.
  const [{ getProvider }, { parseVaultDatum }] = await Promise.all([import("./provider"), import("./datum")]);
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
  const [loading, setLoading] = useState(true);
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

const PROVIDER_VKH = pubKeyHashOf(PROVIDER_ADDRESS);

/** The single vault owned by this subscriber (by datum.subscriber vkh), if any. */
export function useMyVault(subscriberVkh: string | null) {
  const { vaults, loading, error, refetch } = useVaults();
  // A wallet can hold several vaults (the CLI evidence run minted five from
  // one key). Show the oldest membership — lowest member number — so the
  // card is stable across reloads instead of following Koios' UTxO order.
  const vault = subscriberVkh
    ? vaults
        // Only this service's vaults: the policy is shared, so a vault with
        // another provider could be anyone's, not a membership of ours.
        .filter((v) => v.datum.subscriber === subscriberVkh && v.datum.provider === PROVIDER_VKH)
        .sort((a, b) => a.memberNumber - b.memberNumber)[0] ?? null
    : null;
  return { vault, loading, error, refetch };
}
