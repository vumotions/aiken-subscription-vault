"use client"

import { useEffect, useState } from "react"
import { useReducedMotion } from "motion/react"

/**
 * The reduced-motion preference, but false until after hydration.
 *
 * `useReducedMotion` reads a media query, which the server does not have, so it
 * is always false during SSR. Any component that changes its *markup* on that
 * value therefore renders one tree on the server and a different one on a
 * machine with the preference set, and React throws the subtree away and
 * rebuilds it — which is both a console error and the opposite of what the
 * user asked for, since the rebuild is the jank.
 *
 * Deferring the value by one tick makes the first client render identical to
 * the server's. The preference then applies on the next render, before anything
 * has had time to animate.
 *
 * Prefer changing animation values over markup regardless; use this for the
 * cases where the markup genuinely has to differ.
 */
export function useReducedMotionAfterMount(): boolean {
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted && Boolean(reduced)
}
