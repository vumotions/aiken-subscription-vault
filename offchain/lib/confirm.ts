import { koiosBase } from "./koios-base";

/** Poll Koios until a submitted tx has at least one confirmation. Submission
 *  only means the node accepted it into the mempool; the vault UTxO a UI
 *  re-reads is unchanged until the tx lands in a block. */
export async function waitForConfirmation(
  hash: string,
  { timeoutMs = 240_000, intervalMs = 6_000 } = {},
): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(`${koiosBase()}/tx_status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ _tx_hashes: [hash] }),
      });
      const [s] = (await res.json()) as Array<{ num_confirmations: number | null }>;
      if (s && (s.num_confirmations ?? 0) >= 1) return true;
    } catch {
      /* transient — keep polling */
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}
