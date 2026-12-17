"use client"

import { motion, useMotionValue } from "motion/react"
import { useEffect, useRef } from "react"
import { useReducedMotionAfterMount } from "@/shared/lib/motion/use-reduced-motion-after-mount"

/**
 * A hairline border lit by blobs orbiting its perimeter.
 *
 * The mask is the same trick either way: the overlay is masked twice — once
 * clipped to the content box, once to the border box — and composited with
 * `xor`, which erases everything but the padding ring, so only what crosses
 * that ring is visible.
 *
 * The motion is the part worth getting right, and it is not what it looks
 * like. An earlier version chased the pointer, which seems the obvious reading
 * of a glow that appears under the cursor. The reference does not track the
 * pointer at all: two blobs travel the rounded-rect perimeter forever at a
 * fixed 4.2s period, half a lap apart. A shared clock lets adjacent cards
 * pick up the same phase when the pointer moves between them.
 *
 * Perimeter position is computed closed-form from the element's own size and
 * border-radius rather than by sampling a path, so it costs nothing per frame.
 */
export function BorderGlow({
  size = 468,
  hoverTargetSelector,
}: {
  size?: number
  hoverTargetSelector?: string
}) {
  const hostRef = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotionAfterMount()

  // Two blobs, half a lap apart — declared rather than mapped, because a hook
  // cannot be called from inside a loop.
  const aX = useMotionValue(0)
  const aY = useMotionValue(0)
  const bX = useMotionValue(0)
  const bY = useMotionValue(0)

  useEffect(() => {
    const host = hostRef.current
    if (!host || reduced) return

    const card = hoverTargetSelector ? host.closest(hoverTargetSelector) : host.parentElement
    if (!card) return

    let raf = 0
    let fadeUntil = 0

    /** Walk the rounded rectangle, returning a point at `t` of one lap. */
    const pointAt = (t: number, w: number, h: number, r: number) => {
      const straightX = Math.max(0, w - 2 * r)
      const straightY = Math.max(0, h - 2 * r)
      const arc = (Math.PI / 2) * r
      const total = 2 * straightX + 2 * straightY + 4 * arc
      let d = ((t % 1) + 1) % 1 * total

      if (d < straightX) return { x: r + d, y: 0 }
      d -= straightX
      if (d < arc) { const a = d / arc * (Math.PI / 2); return { x: w - r + Math.sin(a) * r, y: r - Math.cos(a) * r } }
      d -= arc
      if (d < straightY) return { x: w, y: r + d }
      d -= straightY
      if (d < arc) { const a = d / arc * (Math.PI / 2); return { x: w - r + Math.cos(a) * r, y: h - r + Math.sin(a) * r } }
      d -= arc
      if (d < straightX) return { x: w - r - d, y: h }
      d -= straightX
      if (d < arc) { const a = d / arc * (Math.PI / 2); return { x: r - Math.sin(a) * r, y: h - r + Math.cos(a) * r } }
      d -= arc
      if (d < straightY) return { x: 0, y: h - r - d }
      d -= straightY
      const a = d / arc * (Math.PI / 2)
      return { x: r - Math.cos(a) * r, y: r - Math.sin(a) * r }
    }

    const frame = (now: number) => {
      if (host.dataset.lit !== "true" && now >= fadeUntil) {
        raf = 0
        return
      }
      const rect = host.getBoundingClientRect()
      const radius = Math.min(
        parseFloat(getComputedStyle(host).borderRadius) || 0,
        Math.min(rect.width, rect.height) / 2,
      )
      const t = (now / 4200) % 1
      const a = pointAt(t, rect.width, rect.height, radius)
      const b = pointAt(t + 0.5, rect.width, rect.height, radius)
      aX.set(a.x)
      aY.set(a.y)
      bX.set(b.x)
      bY.set(b.y)
      raf = requestAnimationFrame(frame)
    }

    const run = () => {
      host.dataset.lit = "true"
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const stop = () => {
      if (host.dataset.lit === "true") fadeUntil = performance.now() + 240
      host.dataset.lit = "false"
    }

    // Draw while hovered and through the fade-out, then release the frame loop.
    let onScreen = false
    let hovered = card.matches(":hover")
    const sync = () => (onScreen && hovered ? run() : stop())

    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = Boolean(entry?.isIntersecting)
        hovered = card.matches(":hover")
        sync()
      },
      { rootMargin: "200px" },
    )
    observer.observe(card)

    const enter = () => { hovered = true; sync() }
    const leave = () => { hovered = false; sync() }
    card.addEventListener("pointerenter", enter)
    card.addEventListener("pointerleave", leave)

    return () => {
      stop()
      cancelAnimationFrame(raf)
      observer.disconnect()
      card.removeEventListener("pointerenter", enter)
      card.removeEventListener("pointerleave", leave)
    }
  }, [reduced, aX, aY, bX, bY, hoverTargetSelector])

  if (reduced) return null

  return (
    <span className="lx-border-glow" ref={hostRef} aria-hidden data-lit="false">
      <motion.span className="lx-border-glow__blob" style={{ width: size, height: size, x: aX, y: aY }} />
      <motion.span className="lx-border-glow__blob" style={{ width: size, height: size, x: bX, y: bY }} />
    </span>
  )
}
