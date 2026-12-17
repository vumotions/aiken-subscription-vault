import { SEQUENCE_REST_T, SNAP_TIME_S } from "./constants"

/**
 * Section 10's helpers and derived per-frame values, transcribed verbatim.
 *
 * This port only ever renders `SEQUENCE_REST_T` (2.6s, fully settled) — the
 * source extract's own "NOT FOUND IN SOURCE" #3 states the shipped
 * `"wait" -> "play"` transition is unreachable from the component's initial
 * state, and the live reference was never observed rendering anything but
 * this pose either. `restSequenceValues()` below is what every one of these
 * formulas collapses to at `t = 2.6`; the raw formulas stay here, unused by
 * the live render path, so a future `play` wire-up has a correct landing
 * spot instead of having to re-derive them from the source extract again.
 */

export function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x))
}

/** `w(e, t, a)` — smoothstep between `e` and `t` at `a`. */
export function smoothstepAt(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/** `b(e, t, a)` — the underdamped step response driving the per-shard snap. */
export function underdampedStep(elapsed: number, omega: number, zeta: number): number {
  if (elapsed <= 0) return 0
  const s = omega * Math.sqrt(1 - zeta * zeta)
  return (
    1 -
    Math.exp(-zeta * omega * elapsed) *
      (Math.cos(s * elapsed) + ((zeta * omega) / s) * Math.sin(s * elapsed))
  )
}

/** `snapAt(i)` — per-shard snap time, outer letters later than inner ones. */
export function snapAt(shardHomeX: number, inkWidthHalf: number, rnd: number): number {
  return SNAP_TIME_S + 0.09 * Math.min(1, Math.abs(shardHomeX) / inkWidthHalf) + 0.025 * rnd
}

export interface SequenceValues {
  impactFlash: number
  dolly: number
  shakeAmp: number
  keyLightWindow: number
  maskAmount: number
  fillGain: number
}

/** Every per-frame derived value at `t`, verbatim (section 10). */
export function sequenceValuesAt(t: number): SequenceValues {
  const d = t - SNAP_TIME_S
  const impactFlash =
    d < 0 ? 0 : (1 - Math.exp(-d / 0.02)) * Math.exp(-d / 0.38) * (1 - smoothstepAt(2.1, 2.6, t))
  const dolly =
    1 -
    0.085 *
      smoothstepAt(0, 1.15, t) *
      (1 - (d < 0 ? 0 : underdampedStep(d, 2 * Math.PI * 2.2, 0.5)))
  const shakeAmp = d < 0 ? 0 : 0.012 * Math.exp(-d / 0.07)
  const keyLightWindow = smoothstepAt(0.1, 0.6, t) * (1 - smoothstepAt(0.9, 1.35, t))
  const maskAmount = smoothstepAt(1.15, 2.4, t)
  const fillGain = smoothstepAt(1.15 - 0.3, 2, t)
  return { impactFlash, dolly, shakeAmp, keyLightWindow, maskAmount, fillGain }
}

/** What the render path actually uses — `sequenceValuesAt(SEQUENCE_REST_T)`,
 * computed once since none of its inputs change at rest. */
export const REST_SEQUENCE_VALUES: SequenceValues = sequenceValuesAt(SEQUENCE_REST_T)
