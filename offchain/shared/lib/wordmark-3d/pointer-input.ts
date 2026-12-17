import { animate, type MotionValue, motionValue } from "motion"
import { LENS_AMOUNT_SPRING, LENS_POSITION_SPRING, TILT_SPRING } from "./constants"

export interface PointerInput {
  tiltX: MotionValue<number>
  tiltY: MotionValue<number>
  /** Raw normalised pointer position (-1..1), section 8.5's `px`/`py` —
   * what `pose()`'s point-light step actually reads as `pointerX`/`pointerY`
   * (section 7.1), distinct from the already-scaled `tiltX`/`tiltY`. */
  pointerX: MotionValue<number>
  pointerY: MotionValue<number>
  /** The tilt-side hover 0→1 — section 7.1/9's `d`/`e.hover` (word push,
   * scale, point-light blend). Sprung with the same `MOTION` config as
   * tilt itself, since the reference wraps tiltX/tiltY/hover in one
   * react-spring call. */
  hover: MotionValue<number>
  /** The lens's own amount spring (section 8.4's `E`/`S`) — independently
   * timed from `hover` above, even though both start at the same pointer
   * event. */
  lensAmount: MotionValue<number>
  lensX: MotionValue<number>
  lensY: MotionValue<number>
  dispose: () => void
}

/**
 * `bindPointerTilt` (section 8.5) + the lens springs (section 8.4), both
 * listening on the same host — the reference binds both to
 * `host.closest(".sf-panel") ?? host`; this component has no larger "panel"
 * ancestor of its own, so the host passed in here (the wordmark's own mount
 * element) *is* that boundary.
 *
 * tension -> stiffness, friction -> damping (every spring in this file,
 * converted the way the rest of this codebase's motion vocabulary is).
 */
export function createPointerInput(host: HTMLElement): PointerInput {
  const tiltX = motionValue(0)
  const tiltY = motionValue(0)
  const pointerX = motionValue(0)
  const pointerY = motionValue(0)
  const hover = motionValue(0)
  const lensAmount = motionValue(0)
  const lensX = motionValue(0)
  const lensY = motionValue(0)

  /** Mirrors section 8.4's `E.m.goal` check without needing to read motion's
   * internal animation state — true once a lens-amount animation toward 1
   * has been requested and not yet cancelled by a leave. */
  let lensEntered = false

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return
    const rect = host.getBoundingClientRect()
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    if (!inside) {
      leave()
      return
    }

    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1
    const ny = 1 - ((event.clientY - rect.top) / rect.height) * 2
    animate(tiltX, -(0.2 * ny), TILT_SPRING)
    animate(tiltY, 0.11 * nx, TILT_SPRING)
    animate(pointerX, nx, TILT_SPRING)
    animate(pointerY, ny, TILT_SPRING)
    animate(hover, 1, TILT_SPRING)

    if (!lensEntered) {
      lensX.jump(event.clientX)
      lensY.jump(event.clientY)
      lensEntered = true
    }
    animate(lensX, event.clientX, LENS_POSITION_SPRING)
    animate(lensY, event.clientY, LENS_POSITION_SPRING)
    animate(lensAmount, 1, LENS_AMOUNT_SPRING)
  }

  const leave = () => {
    animate(tiltX, 0, TILT_SPRING)
    animate(tiltY, 0, TILT_SPRING)
    animate(hover, 0, TILT_SPRING)
    animate(lensAmount, 0, LENS_AMOUNT_SPRING)
    lensEntered = false
  }

  host.addEventListener("pointermove", onMove)
  host.addEventListener("pointerleave", leave)

  return {
    tiltX,
    tiltY,
    pointerX,
    pointerY,
    hover,
    lensAmount,
    lensX,
    lensY,
    dispose() {
      host.removeEventListener("pointermove", onMove)
      host.removeEventListener("pointerleave", leave)
    },
  }
}
