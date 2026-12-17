// Blockfrost provider + a pre-wired MeshTxBuilder for Preprod.

import { BlockfrostProvider, MeshTxBuilder } from "@meshsdk/core";

/** Blockfrost provider keyed by NEXT_PUBLIC_BLOCKFROST_PROJECT_ID (preprod key). */
export function getProvider(): BlockfrostProvider {
  const key = process.env.NEXT_PUBLIC_BLOCKFROST_PROJECT_ID;
  if (!key) {
    throw new Error("NEXT_PUBLIC_BLOCKFROST_PROJECT_ID is not set");
  }
  return new BlockfrostProvider(key);
}

/** A MeshTxBuilder that fetches + submits through Blockfrost, set to Preprod. */
export function newTxBuilder(): MeshTxBuilder {
  const provider = getProvider();
  const builder = new MeshTxBuilder({
    fetcher: provider,
    submitter: provider,
    verbose: false,
  });
  builder.setNetwork("preprod");
  return builder;
}
