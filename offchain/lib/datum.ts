// VaultDatum <-> Plutus Data codec and redeemer builders.
// Field order MUST match VaultDatum in lib/subscription_vault/types.ak.

import { mConStr, mConStr0, mConStr1, deserializeDatum } from "@meshsdk/core";

export type VaultDatum = {
  provider: string; // vkh hex
  subscriber: string; // vkh hex
  policy: string; // policy id hex (== script hash)
  tokenBody: string; // shared CIP-68 body hex
  memberNumber: number;
  paidCycles: number;
  nextCharge: number; // POSIX ms
};

/** Encode a VaultDatum to inline Plutus Data (constructor 0, 7 fields). */
export function vaultDatum(d: VaultDatum) {
  return mConStr0([
    d.provider,
    d.subscriber,
    d.policy,
    d.tokenBody,
    d.memberNumber,
    d.paidCycles,
    d.nextCharge,
  ]);
}

/** Decode inline datum CBOR back into a VaultDatum. */
export function parseVaultDatum(cbor: string): VaultDatum {
  // deserializeDatum returns { fields: [...] } with bytes/int leaves.
  const d = deserializeDatum(cbor) as { fields: Array<{ bytes?: string; int?: number | bigint }> };
  const f = d.fields;
  const asBytes = (i: number) => f[i].bytes ?? "";
  const asInt = (i: number) => Number(f[i].int ?? 0);
  return {
    provider: asBytes(0),
    subscriber: asBytes(1),
    policy: asBytes(2),
    tokenBody: asBytes(3),
    memberNumber: asInt(4),
    paidCycles: asInt(5),
    nextCharge: asInt(6),
  };
}

// --- Redeemers (constructor index matches the Aiken enum order) ------------

// SpendRedeemer: TopUp | Charge | ChargeViaBatch | Cancel
export const rTopUp = () => mConStr0([]);
export const rCharge = () => mConStr1([]);
export const rChargeViaBatch = () => mConStr(2, []);
export const rCancel = () => mConStr(3, []);

// MintRedeemer: Subscribe | BurnPair
export const rSubscribe = () => mConStr0([]);
export const rBurnPair = () => mConStr1([]);

// BatchRedeemer: Collect
export const rCollect = () => mConStr0([]);
