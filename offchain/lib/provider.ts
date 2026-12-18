// Koios provider + a pre-wired MeshTxBuilder for Preprod.
//
// Blockfrost stopped accepting new registrations (shutting down entirely —
// Preprod API access ends 30 Dec 2026), so this uses Koios instead: a free,
// public Cardano API that needs no signup or key at all.

import { type IEvaluator, KoiosProvider, MeshTxBuilder } from "@meshsdk/core";
import { koiosBase } from "./koios-base";

let cached: KoiosProvider | null = null;

export { koiosBase };

export function getProvider(): KoiosProvider {
  // In the browser: the same-origin proxy (custom-host form). Off the
  // browser: Koios by network name, since the custom-host form always sends
  // an `Authorization: Bearer` header that public Koios rejects with 403.
  if (!cached) {
    cached =
      typeof window === "undefined" ? new KoiosProvider("preprod") : new KoiosProvider(koiosBase());
  }
  return cached;
}

/**
 * Koios's evaluator with Mesh's one mis-mapped redeemer tag fixed.
 *
 * Koios proxies Ogmios v6, which names a withdrawal redeemer's purpose
 * "withdraw". Mesh's Koios provider upper-cases that to "WITHDRAW", but the
 * builder only knows the ledger tag "REWARD", so the Withdraw-Zero redeemer
 * came back with no budget at all (seen live on Preprod). Renaming that one
 * tag lets every transaction, Batch Collect included, be evaluated and pay
 * for exactly the units its scripts use, never a hand-picked guess.
 */
function evaluatorOf(provider: KoiosProvider): IEvaluator {
  return {
    async evaluateTx(tx, additionalUtxos, additionalTxs) {
      const actions = await provider.evaluateTx(tx, additionalUtxos, additionalTxs);
      return actions.map((a) =>
        (a.tag as string) === "WITHDRAW" ? { ...a, tag: "REWARD" as const } : a,
      );
    },
  };
}

/** A MeshTxBuilder that fetches, evaluates and submits through Koios, on
 *  Preprod. Script budgets are always measured, never guessed. */
export function newTxBuilder(): MeshTxBuilder {
  const provider = getProvider();
  const builder = new MeshTxBuilder({
    fetcher: provider,
    submitter: provider,
    evaluator: evaluatorOf(provider),
    verbose: false,
  });
  builder.setNetwork("preprod");
  return builder;
}
