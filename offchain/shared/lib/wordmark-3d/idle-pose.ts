import type { Group } from "three"
import { HALF_THICKNESS, IDLE_CYCLE_MS, LETTER_PHASE_STEP } from "./constants"

export interface IdleWord {
  group: Group
  /** Each letter's own group, positioned at its `home` in the idle-pose
   * coordinate space (font units, pre-scale). */
  letterGroups: { group: Group; home: { x: number; y: number }; index: number }[]
}

export interface IdleInput {
  /** Elapsed ms since the scene mounted — drives the 9s cycle. */
  elapsedMs: number
  /** 0..1, from the tilt/lens pointer spring. */
  hover: number
  tiltX: number
  tiltY: number
  /** `fontPx / WORDMARK_UPM` — model-to-screen scale (section 9's `l`). */
  scale: number
  fontPx: number
}

export interface IdlePoseResult {
  /** The word's own X/Y after idle bob — camera.ts's dolly re-centres on this. */
  wordX: number
  wordY: number
  h: number
}

/**
 * `pose()`'s idle animation (section 9), verbatim. `baselineY`/`stageHeight`
 * anchor the word to the DOM measurement so the 3D word lands exactly where
 * the CSS word would; every letter still gets its own per-letter bob/roll at
 * double frequency with the 0.55 rad per-index phase step.
 *
 * The reference's per-letter `reveal[i]` term (an entrance ramp 0→1, tied to
 * the same sequence clock this port keeps pinned at rest — see
 * assemble-sequence.ts) is dropped: every letter is always fully revealed.
 * The dynamic import + fade-in in lx-wordmark-3d.tsx is this build's
 * entrance instead.
 */
export function applyIdlePose(
  word: IdleWord,
  input: IdleInput,
  stageHeight: number,
  baselineY: number,
  pivotY: number
): IdlePoseResult {
  const h = ((input.elapsedMs / IDLE_CYCLE_MS) % 1) * Math.PI * 2
  const n = input.fontPx
  const l = input.scale

  const wordX = 0
  const wordY = stageHeight / 2 - baselineY + pivotY * l + 0.018 * Math.sin(h) * n
  const wordZ = -(HALF_THICKNESS * l) + 0.14 * input.hover * n

  word.group.position.set(wordX, wordY, wordZ)
  word.group.rotation.set(
    input.tiltX + 0.03 * Math.sin(h + 0.6),
    input.tiltY + 0.022 * Math.sin(2 * h + 1.3),
    0
  )
  word.group.scale.setScalar(1 + 0.012 * input.hover)

  for (const letter of word.letterGroups) {
    const s = Math.sin(2 * h - LETTER_PHASE_STEP * letter.index)
    letter.group.scale.setScalar(l)
    letter.group.position.set(letter.home.x * l, letter.home.y * l + 0.012 * s * n, 0)
    letter.group.rotation.set(0.02 * s, 0.015 * s, 0)
  }

  return { wordX, wordY, h }
}
