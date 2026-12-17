import { PointLight, RectAreaLight, type Scene } from "three"
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js"
import { LOOK } from "./constants"
import type { WordmarkPalette } from "./palette"

export interface WordmarkLights {
  /** The pointer / key point light — distance 0, decay 0 (section 7). */
  light: PointLight
  /** The sweep light — only the `strips` studio (platinum) sets `look.sweep`. */
  sweepLight: RectAreaLight
  /** Assemble-only roaming key light; intensity 0 outside the assemble window. */
  keyLight: PointLight
}

let rectAreaLightLibInitialized = false

/** Three light objects, no more — no ambient/hemisphere/directional/spot
 * light exists in the reference; everything else comes off the env map. */
export function createLights(palette: WordmarkPalette, scene: Scene): WordmarkLights {
  const light = new PointLight(palette.cream, LOOK.pointer.base, 0, 0)

  if (!rectAreaLightLibInitialized) {
    RectAreaLightUniformsLib.init()
    rectAreaLightLibInitialized = true
  }
  const sweepLight = new RectAreaLight(0xffffff, LOOK.sweep.intensity, 1, 1)

  const keyLight = new PointLight(palette.cream, 0, 0, 0)

  scene.add(light, sweepLight, keyLight)
  return { light, sweepLight, keyLight }
}

export function disposeLights(lights: WordmarkLights, scene: Scene): void {
  scene.remove(lights.light, lights.sweepLight, lights.keyLight)
}

/** `pose()`'s point-light step (section 7.1), verbatim. `h` is the idle
 * clock in radians over the 9s cycle; `hover` 0→1; `pointerX/Y` already in
 * the -1..1 (tiltX source) range the reference reads off the tilt callback. */
export function updatePointLight(
  light: PointLight,
  palette: WordmarkPalette,
  h: number,
  hover: number,
  pointerX: number,
  pointerY: number,
  viewWidth: number,
  viewHeight: number,
  fontPx: number
): void {
  const sweepX = 0.9 * Math.sin(h)
  const v = lerp(sweepX, pointerX, hover)
  const g = lerp(0.35, pointerY, hover)
  light.position.set((v * viewWidth) / 2, (g * viewHeight) / 2, 1.6 * fontPx)
  light.intensity = LOOK.pointer.base + hover * LOOK.pointer.hover
  light.color.copy(palette.cream).lerp(palette.blue, (v + 1) / 2)
}

/** The RectAreaLight sweep (section 7.1, platinum branch), verbatim. */
export function updateSweepLight(
  sweepLight: RectAreaLight,
  palette: WordmarkPalette,
  h: number,
  inkWidth: number,
  scale: number,
  fontPx: number,
  wordY: number
): void {
  const sweep = LOOK.sweep
  const t = Math.sin(h + 0.4) * ((inkWidth * scale) / 2) * 1.15
  sweepLight.width = sweep.width * fontPx
  sweepLight.height = sweep.height * fontPx
  sweepLight.position.set(t, wordY, 1.2 * fontPx)
  sweepLight.lookAt(0.6 * t, wordY, 0)
  sweepLight.intensity = sweep.intensity
  sweepLight.color.copy(palette.cream).lerp(palette.blue, 0.5 + 0.5 * Math.sin(h))
}

/** The assemble-only roaming key light (section 7.1). At the rest pose
 * (`z === 0`, see assemble-sequence.ts) this collapses to intensity 0 and is
 * a no-op — kept so a future `wait -> play` wire-up has somewhere to land. */
export function updateKeyLight(
  keyLight: PointLight,
  palette: WordmarkPalette,
  inkWidth: number,
  scale: number,
  fontPx: number,
  zWindow: number,
  sequenceL: number
): void {
  keyLight.position.set(
    Math.sin(sequenceL) * inkWidth * scale * 0.55,
    fontPx * (0.9 + 0.5 * Math.cos(1.3 * sequenceL)),
    2.2 * fontPx
  )
  keyLight.intensity = 16 * zWindow
  keyLight.color.copy(palette.cream).lerp(palette.blue, 0.5 + 0.5 * Math.sin(sequenceL))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
