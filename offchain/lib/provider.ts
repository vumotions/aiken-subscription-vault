// Koios provider + a pre-wired MeshTxBuilder for Preprod.
//
// Blockfrost stopped accepting new registrations (shutting down entirely —
// Preprod API access ends 30 Dec 2026), so this uses Koios instead: a free,
// public Cardano API that needs no signup or key at all.

import { KoiosProvider, MeshTxBuilder } from "@meshsdk/core";

let cached: KoiosProvider | null = null;

export function getProvider(): KoiosProvider {
  if (!cached) cached = new KoiosProvider("preprod");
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
