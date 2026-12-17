/** `mulberry32` — the exact PRNG the reference seeds its shard RNG with
 * (section 2.4: seed `0x9e3779b9` for fracture, `24301` for per-shard attrs).
 * Deterministic so the same word always fractures the same way. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
