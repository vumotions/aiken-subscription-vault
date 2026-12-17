"use client"

import type { MotionStyle } from "motion/react"
import { motion, useMotionValue, useSpring, useTransform } from "motion/react"
import { useReducedMotionAfterMount } from "@/shared/lib/motion/use-reduced-motion-after-mount"
import { useCallback, useEffect, useRef, useState } from "react"
import { springs } from "@/shared/lib/motion/spring-presets"

/**
 * Pointer tilt with a light that follows the cursor.
 *
 * The reference system normalises the pointer to [-1, 1] inside the element's
 * own rect and feeds a spring, with the vertical axis tilted roughly twice as
 * hard as the horizontal — a card that tilts equally on both axes reads as a
 * toy, while a stronger vertical response reads as weight. The ratio is kept
 * here; only the amplitude is ours.
 *
 * On a light ground a specular glare does nothing, because there is no darkness
 * for it to stand out against. What sells the tilt instead is the shadow
 * swinging the opposite way, as if a fixed light sat above the page — so the
 * shadow offset is derived from the same two values that drive the rotation.
 */
export function TiltCard({
  children,
  className,
  /** Maximum vertical tilt in degrees. The horizontal axis gets 55% of it. */
  amplitude = 6,
  /** Paint a card surface — bevel, ring and a cast shadow that follows the tilt. */
  surface = false,
}: {
  children: React.ReactNode
  className?: string
  amplitude?: number
  surface?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotionAfterMount()
  const [fine, setFine] = useState(false)

  // Raw pointer position, normalised to the element. Springs smooth it so the
  // card keeps moving for a beat after the cursor stops.
  const nx = useMotionValue(0)
  const ny = useMotionValue(0)
  const hover = useMotionValue(0)

  const sx = useSpring(nx, springs.base)
  const sy = useSpring(ny, springs.base)
  const sh = useSpring(hover, springs.brisk)

  const rotateX = useTransform(sy, (v) => -v * amplitude)
  const rotateY = useTransform(sx, (v) => v * amplitude * 0.55)
  // Light sits above the page, so the shadow travels against the tilt.
  const shadowX = useTransform(sx, (v) => -v * 14)
  const shadowY = useTransform(sy, (v) => 10 + v * 10)
  const spotX = useTransform(sx, (v) => `${50 + v * 50}%`)
  const spotY = useTransform(sy, (v) => `${50 - v * 50}%`)
  // Only the cast shadow belongs here — it is derived from the tilt. Bevels and
  // rings belong to whatever class is passed in: baking a card's surface into
  // the tilt painted a bright hairline straight across the footer wordmark.
  const boxShadow = useTransform(
    [shadowX, shadowY],
    ([x, y]: number[]) =>
      surface
        ? `var(--lx-bevel), inset 0 0 0 1px var(--lx-line-soft), ${x}px ${y}px 34px -14px color-mix(in srgb, var(--lx-shadow-tint) 40%, transparent)`
        : "none",
  )

  useEffect(() => {
    // A tilt that only a mouse can trigger must not ship to touch devices,
    // where it would fire once on tap and stick.
    setFine(window.matchMedia("(pointer: fine)").matches)
  }, [])

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect()
      nx.set(((event.clientX - rect.left) / rect.width) * 2 - 1)
      ny.set(1 - ((event.clientY - rect.top) / rect.height) * 2)
      hover.set(1)
    },
    [nx, ny, hover],
  )

  const onPointerLeave = useCallback(() => {
    nx.set(0)
    ny.set(0)
    hover.set(0)
  }, [nx, ny, hover])

  if (reduced || !fine) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    )
  }

  return (
    <div style={{ perspective: 900 }}>
      <motion.div
        ref={ref}
        className={className}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        // Motion drives the three custom properties the spotlight reads. They
        // are not part of MotionStyle's known keys, hence the assertion.
        style={
          {
            rotateX,
            rotateY,
            boxShadow,
            transformStyle: "preserve-3d",
            "--lx-spot-x": spotX,
            "--lx-spot-y": spotY,
            "--lx-spot-strength": sh,
          } as MotionStyle
        }
      >
        <span className="lx-spot" aria-hidden />
        {children}
      </motion.div>
    </div>
  )
}
