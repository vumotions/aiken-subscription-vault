"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import type { WordmarkSceneState } from "@/shared/lib/wordmark-3d/use-wordmark-3d"
import { LxWordmark } from "./lx-wordmark"

const Wordmark3DCanvas = dynamic(
  () => import("@/shared/lib/wordmark-3d/wordmark-3d-canvas").then((m) => m.Wordmark3DCanvas),
  { ssr: false }
)

/** `(hover: hover) and (pointer: fine) and (min-width: 1024px)` (section 1,
 * gate 1) — read the same way the reference does, via `useSyncExternalStore`
 * over a shared `matchMedia`, so a resize across the breakpoint is live. */
const DESKTOP_HOVER_QUERY = "(hover: hover) and (pointer: fine) and (min-width: 1024px)"
function useDesktopHoverCapable(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(DESKTOP_HOVER_QUERY)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    () => window.matchMedia(DESKTOP_HOVER_QUERY).matches,
    () => false
  )
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia("(prefers-reduced-motion: reduce)")
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  )
}

/** Loads the 3D scene when the footer enters view on an eligible desktop. */
export function LxWordmark3D() {
  const hostRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [sceneState, setSceneState] = useState<WordmarkSceneState>("loading")

  const capable = useDesktopHoverCapable()
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    setHost(el)
    // One-shot gate. Toggling on every intersection change tore the scene down
    // and rebuilt it each time the footer left the viewport, which reads as the
    // mark blinking out and back on scroll. Mount once, then stay mounted.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setActive(true)
          observer.disconnect()
        }
      },
      { threshold: 0.05 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const shouldMount = capable && !reducedMotion && active
  const onStateChange = useCallback((next: WordmarkSceneState) => setSceneState(next), [])

  const dataState: "idle" | WordmarkSceneState = shouldMount ? sceneState : "idle"
  return (
    <div
      className="lx-wordmark-3d"
      ref={hostRef}
      data-state={dataState}
      style={{ position: "relative" }}
    >
      <div className="lx-wordmark-3d__word">
        <LxWordmark />
      </div>
      {shouldMount && host ? <Wordmark3DCanvas host={host} onStateChange={onStateChange} /> : null}
    </div>
  )
}
