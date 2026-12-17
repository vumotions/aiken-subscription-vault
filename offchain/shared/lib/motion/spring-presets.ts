/**
 * Spring presets — the motion vocabulary for the v2 language.
 *
 * Every UI movement on this site is a spring, not a timed curve. CSS
 * transitions stay for colour only (see styles/v2/tokens.css). The numbers come
 * from measuring the reference site's react-spring configs, converted to
 * `motion`'s solver: react-spring `tension` is `stiffness`, `friction` is
 * `damping`, and both libraries default `mass` to 1, so the values transfer
 * directly and the perceived settle is the same.
 *
 * Pick by intent, not by number — that is what keeps motion consistent as more
 * surfaces adopt it.
 */
import type { Transition } from "motion/react"

type SpringName =
  | "soft"
  | "reveal"
  | "rush"
  | "gentle"
  | "base"
  | "smooth"
  | "brisk"
  | "snappy"
  | "tight"
  | "immediate"
  | "thumb"
  | "lift"
  | "settle"

const spring = (stiffness: number, damping: number): Transition => ({
  type: "spring",
  stiffness,
  damping,
  mass: 1,
})

export const springs: Record<SpringName, Transition> = {
  /** Long, unhurried settle. Hero text. */
  soft: spring(60, 26),
  /** Scroll entrances. Measured off the reference's Reveal, which is brisker
   *  than it feels — a slow entrance on a long page means the reader has
   *  already scrolled past before it arrives. */
  reveal: spring(220, 30),
  /** The catch-up used when the reader is scrolling fast enough that a normal
   *  entrance would land behind them. */
  rush: spring(520, 46),
  /** Entrances for anything large enough that a fast arrival looks abrupt. */
  gentle: spring(120, 24),
  /** The default. Panels, cards, list items. */
  base: spring(170, 26),
  /** Slightly more eager than base — accordions, tab panels. */
  smooth: spring(220, 26),
  /** Dropdowns and popovers, where a slow open feels unresponsive. */
  brisk: spring(260, 28),
  /** Toggles, chips, small state flips. */
  snappy: spring(320, 26),
  /** Drag release and snapping. */
  tight: spring(380, 30),
  /** Near-instant but still physical. Hover and pressed states. */
  immediate: spring(1280, 64),
  /** A shared indicator chasing the active item. Stiffer than `immediate` and
   *  heavily damped: it has to arrive before the eye follows, with no overshoot
   *  that would read as the indicator overrunning its target. */
  thumb: spring(1600, 80),
  /** Lifting something out of the way before replacing it. Deliberately faster
   *  than the thing that lands afterwards. */
  lift: spring(1600, 60),
  /** Landing. Softer than `lift`, so arrival reads as settling rather than
   *  snapping — the asymmetry is what makes a swap feel considered. */
  settle: spring(900, 48),
}

/** Collapses any spring to a no-op for users who asked for less motion. */
export const noMotion: Transition = { duration: 0 }

export function transition(name: SpringName, reduced: boolean | null): Transition {
  return reduced ? noMotion : springs[name]
}

/**
 * Per-item delay for a staggered group.
 *
 * Capped by index rather than by time, which is how the reference does it: past
 * the sixth item every remaining one arrives together. A time cap lets a long
 * list keep accumulating delay up to the ceiling, so the tail still trickles;
 * an index cap turns the tail into a single group and the whole row lands while
 * the reader is still looking at it.
 */
export function stagger(index: number, step = 0.04, maxIndex = 6): number {
  return Math.min(index, maxIndex) * step
}
