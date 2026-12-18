// Koios provider + a pre-wired MeshTxBuilder for Preprod.
//
// Blockfrost stopped accepting new registrations (shutting down entirely —
// Preprod API access ends 30 Dec 2026), so this uses Koios instead: a free,
// public Cardano API that needs no signup or key at all.

import { KoiosProvider, MeshTxBuilder } from "@meshsdk/core";
import { koiosBase } from "./koios-base";

let cached: KoiosProvider | null = null;

export { koiosBase };

export function getProvider(): KoiosProvider {
  if (!cached) cached = new KoiosProvider(koiosBase());
  return cached;
}

/** A MeshTxBuilder that fetches + submits through Koios, set to Preprod. */
export function newTxBuilder(): MeshTxBuilder {
  const provider = getProvider();
  const builder = new MeshTxBuilder({
    fetcher: provider,
    submitter: provider,
    evaluator: provider,
    verbose: false,
  });
  builder.setNetwork("preprod");
  return builder;
}

/**
 * A builder with no evaluator, for txs whose redeemers all carry explicit
 * exUnits. Koios's evaluator returns no units for the withdraw-zero redeemer
 * (confirmed live), and MeshTxBuilder evaluates whenever an evaluator is set,
 * so Batch Collect must be built without one. The node still re-runs every
 * script at submission, so this changes nothing about on-chain safety.
 */
export function newTxBuilderNoEval(): MeshTxBuilder {
  const provider = getProvider();
  const builder = new MeshTxBuilder({ fetcher: provider, submitter: provider, verbose: false });
  builder.setNetwork("preprod");
  return builder;
}
