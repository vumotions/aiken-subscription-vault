"use client"

import { motion, useSpring } from "motion/react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { springs } from "@/shared/lib/motion/spring-presets"
import { useReducedMotionAfterMount } from "@/shared/lib/motion/use-reduced-motion-after-mount"

type Box = { x: number; y: number; width: number; height: number }

/**
 * One shared indicator that slides to whichever item is active.
 *
 * The obvious implementation — a background on each row, faded in and out by
 * its own transition — looks wrong the moment the pointer sweeps a list: every
 * row fades independently, so three of them are half-lit at once and the eye
 * reads flicker. A single element that measures the active row and travels to
 * it reads as one object being moved, which is what the reference does.
 *
 * Measurement is by offset box rather than getBoundingClientRect, so the values are
 * already relative to the positioned container and survive the page scrolling
 * underneath.
 */
export function SlidingThumb({
  containerRef,
  activeSelector,
  className,
  initiallyVisible = false,
}: {
  containerRef: React.RefObject<HTMLElement | null>
  /** Selector for the active item, resolved inside the container. */
  activeSelector: string
  className?: string
  initiallyVisible?: boolean
}) {
  const reduced = useReducedMotionAfterMount()
  const [visible, setVisible] = useState(initiallyVisible)
  const first = useRef(true)

  const x = useSpring(0, springs.thumb)
  const y = useSpring(0, springs.thumb)
  const width = useSpring(0, springs.thumb)
  const height = useSpring(0, springs.thumb)

  const measure = useCallback(() => {
    const container = containerRef.current
    const target = container?.querySelector<HTMLElement>(activeSelector)
    if (!container || !target) {
      setVisible(false)
      return
    }
    let offsetX = target.offsetLeft
    let offsetY = target.offsetTop
    let node = target.offsetParent as HTMLElement | null
    while (node && node !== container) {
      offsetX += node.offsetLeft
      offsetY += node.offsetTop
      node = node.offsetParent as HTMLElement | null
    }
    const box: Box = {
      x: offsetX,
      y: offsetY,
      width: target.offsetWidth,
      height: target.offsetHeight,
    }
    // The first placement must not animate from zero, or the indicator flies in
    // from the corner the first time the menu opens.
    const jump = first.current || reduced
    for (const [value, next] of [
      [x, box.x],
      [y, box.y],
      [width, box.width],
      [height, box.height],
    ] as const) {
      if (jump) value.jump(next)
      else value.set(next)
    }
    first.current = false
    setVisible(true)
  }, [containerRef, activeSelector, reduced, x, y, width, height])

  useLayoutEffect(() => {
    measure()
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    // Re-measure on layout change — a reflow must move the indicator at once,
    // not animate it to its new home.
    const observer = new ResizeObserver(() => {
      first.current = true
      measure()
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [containerRef, measure])

  return (
    <motion.span
      aria-hidden
      className={className}
      style={{ x, y, width, height, opacity: visible ? 1 : 0 }}
    />
  )
}
