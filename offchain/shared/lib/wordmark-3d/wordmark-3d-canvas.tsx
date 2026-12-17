"use client"

import { useEffect, useRef } from "react"
import { useWordmark3D, type WordmarkSceneState } from "./use-wordmark-3d"

/**
 * The actual three.js mount point — split out from lx-wordmark-3d.tsx so
 * that file can `next/dynamic(..., { ssr: false })` import *this* component
 * only, keeping three.js and every module it pulls in out of the server
 * bundle entirely (and out of the client bundle too, until the gate in
 * lx-wordmark-3d.tsx actually imports this file).
 */
export function Wordmark3DCanvas({
  host,
  onStateChange,
}: {
  host: HTMLElement
  onStateChange: (state: WordmarkSceneState) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hostRef = useRef(host)
  hostRef.current = host

  const state = useWordmark3D(canvasRef, hostRef)

  useEffect(() => {
    onStateChange(state)
  }, [state, onStateChange])

  return (
    <canvas
      ref={canvasRef}
      className="lx-wordmark-3d__canvas"
      aria-hidden
      // Inlined, not left to chrome.css: an unstyled <canvas> takes its own
      // space in flow at its drawing-buffer size (no CSS width/height means
      // the width/height *attributes* — the DPR-scaled backing store —
      // become its rendered box). That shifts the host's height enough to
      // flap it in and out of the mount gate's IntersectionObserver on
      // every (re)mount. Absolutely positioned and 100% means mounting the
      // canvas can never itself change the host's size.
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    />
  )
}
