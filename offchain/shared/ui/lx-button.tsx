"use client"

import type { MotionStyle } from "motion/react"
import { motion, useMotionValue, useSpring } from "motion/react"
import { useReducedMotionAfterMount } from "@/shared/lib/motion/use-reduced-motion-after-mount"
import Link from "next/link"
import { useCallback } from "react"
import { springs } from "@/shared/lib/motion/spring-presets"

type Variant = "primary" | "secondary" | "ghost" | "glass" | "icon"
type Size = "sm" | "md" | "lg"

type Props = {
  children: React.ReactNode
  variant?: Variant
  size?: Size
  href?: string
  className?: string
  /** Shows the spinner while keeping the label — the control must not resize. */
  pending?: boolean
  onClick?: () => void
  type?: "button" | "submit"
  "aria-label"?: string
}

/**
 * The control.
 *
 * Its whole hover behaviour is one spring-driven number, `--lx-hover`, read by
 * the box-shadow stack in primitives.css. The element drives the property on
 * itself rather than through a wrapper, because a wrapper span around a button
 * breaks every layout it is dropped into.
 *
 * `--lx-press` is the same idea for the pointer-down state: it rides
 * `springs.immediate` (named for "hover and pressed states" in the spring
 * vocabulary) from 0 to 1 on pointerdown and back on pointerup/leave, read by
 * the 3% press-scale and, on the primary variant, the ring's halo in
 * primitives.css.
 *
 * `--lx-sheen` reuses the hover spring itself rather than a second value: the
 * diagonal band in `.lx-sheen` is meant to sweep across and fade as the
 * control is entered, then reset instantly on leave — exactly the shape the
 * hover spring already has, so there is nothing to add.
 *
 * Pending shows a spinner and sweeps the control's own border. The sweep alone
 * was tried and removed: on a filled control it is nearly invisible, so the
 * button looked inert while it was working. The width does shift by the width
 * of the spinner — the alternative is a control that gives no sign it is
 * doing anything, which is worse.
 */
export function LxButton({
  children,
  variant = "secondary",
  size = "md",
  href,
  className,
  pending = false,
  onClick,
  type = "button",
  ...rest
}: Props) {
  const reduced = useReducedMotionAfterMount()
  const target = useMotionValue(0)
  const hover = useSpring(target, springs.smooth)
  const pressTarget = useMotionValue(0)
  const press = useSpring(pressTarget, springs.immediate)

  const enter = useCallback(() => target.set(1), [target])
  // Leaving also releases a held press — a pointer that drags off the control
  // must not leave it permanently scaled down.
  const leave = useCallback(() => {
    target.set(0)
    pressTarget.set(0)
  }, [target, pressTarget])
  const pressDown = useCallback(() => pressTarget.set(1), [pressTarget])
  const pressUp = useCallback(() => pressTarget.set(0), [pressTarget])

  const classes = [
    "lx-btn",
    `lx-btn--${variant}`,
    size !== "md" ? `lx-btn--${size}` : "",
    className,
  ]
    .filter(Boolean)
    .join(" ")
  // Always present. Omitting it when reduced produced a style attribute on the
  // server that the client did not render, which fails hydration; the springs
  // just never leave zero instead.
  const style = { "--lx-hover": hover, "--lx-press": press, "--lx-sheen": hover } as MotionStyle

  const content = (
    <>
      {/* The spinner hangs off the label's left edge (absolutely placed), so
          the label never moves and a row of buttons stays aligned. */}
      <span className="lx-btn__label">
        {pending ? <span className="lx-spinner lx-spinner--lead" aria-hidden /> : null}
        {children}
      </span>
      {variant === "primary" ? <span className="lx-sheen" aria-hidden /> : null}
    </>
  )

  const handlers = reduced
    ? {}
    : {
        onPointerEnter: enter,
        onPointerLeave: leave,
        onFocus: enter,
        onBlur: leave,
        onPointerDown: pressDown,
        onPointerUp: pressUp,
        onPointerCancel: pressUp,
      }

  if (href) {
    return (
      <motion.span style={style} className="lx-btn-shell">
        <Link href={href} className={classes} data-pending={pending} {...handlers} {...rest}>
          {content}
        </Link>
      </motion.span>
    )
  }

  return (
    <motion.button
      type={type}
      className={classes}
      style={style}
      data-pending={pending}
      onClick={onClick}
      {...handlers}
      {...rest}
    >
      {content}
    </motion.button>
  )
}
