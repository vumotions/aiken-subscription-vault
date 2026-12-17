import { useEffect, useRef, useState } from "react"
import { measureStage } from "./measure-stage"
import { WordmarkScene } from "./wordmark-scene"

export type WordmarkSceneState = "loading" | "ready" | "failed"

/**
 * Owns a `WordmarkScene` for as long as this component is mounted: builds
 * it once canvas/host refs exist, re-measures the DOM word on every resize,
 * and tears everything down on unmount — the footer this mounts into is
 * itself mounted/unmounted across route changes, not a one-time page load.
 */
export function useWordmark3D(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  hostRef: React.RefObject<HTMLElement | null>
): WordmarkSceneState {
  const [state, setState] = useState<WordmarkSceneState>("loading")
  const sceneRef = useRef<WordmarkScene | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const host = hostRef.current
    if (!canvas || !host) {
      setState("failed")
      return
    }

    let scene: WordmarkScene
    try {
      scene = new WordmarkScene(canvas, host)
    } catch {
      setState("failed")
      return
    }
    sceneRef.current = scene

    // The very first measurement can race the browser's own layout commit
    // for the just-mounted DOM word (host.clientWidth reads 0 for a tick),
    // so a failed first attempt isn't terminal — only report "failed" once
    // every resize-driven retry has also come up empty.
    let started = false
    const applyLayout = () => {
      const layout = measureStage(host)
      if (!layout || layout.width === 0 || layout.height === 0) {
        if (!started) setState("failed")
        return false
      }
      scene.setLayout(layout)
      if (!started) {
        started = true
        scene.start()
        setState("ready")
      }
      return true
    }

    applyLayout()

    const resizeObserver = new ResizeObserver(() => applyLayout())
    resizeObserver.observe(host)

    return () => {
      resizeObserver.disconnect()
      scene.dispose()
      sceneRef.current = null
    }
  }, [canvasRef, hostRef])

  return state
}
