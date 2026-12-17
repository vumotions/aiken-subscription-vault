import { MathUtils, PerspectiveCamera } from "three"

export interface StageLayout {
  width: number
  height: number
  fontPx: number
  baselineY: number
}

export interface CameraRig {
  camera: PerspectiveCamera
  /** Distance from the origin — reused by the idle word-depth offset and by
   * the assemble dolly/frustum math. */
  distance: number
}

/** `setLayout()` (section 4) — recomputes the camera so the word fills the
 * stage exactly. `inkWidth`/`fontPx` are font units and CSS px respectively;
 * `1.7`/`2.5` are the reference's own framing margins (verbatim). */
export function createCameraRig(): CameraRig {
  // Placeholder, immediately overwritten by setLayout — matches the
  // reference's own `new PerspectiveCamera(15, 1, 1, 1e4)`.
  return { camera: new PerspectiveCamera(15, 1, 1, 1e4), distance: 1 }
}

export function setLayout(rig: CameraRig, inkWidth: number, layout: StageLayout): void {
  const distance = Math.max(1.7 * ((inkWidth * layout.fontPx) / 1000), 2.5 * layout.height)
  rig.distance = distance
  rig.camera.fov = MathUtils.radToDeg(2 * Math.atan(layout.height / 2 / distance))
  rig.camera.aspect = layout.width / layout.height
  rig.camera.near = 0.2 * distance
  rig.camera.far = 3 * distance
  rig.camera.position.set(0, 0, distance)
  rig.camera.lookAt(0, 0, 0)
  rig.camera.updateProjectionMatrix()
}

export interface StageRect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * The assemble variant's per-frame off-centre frustum (section 4), verbatim.
 * `dolly`/`shakeAmp` come from assemble-sequence.ts; at the rest pose
 * (`impactFlash = 0`, `t = SEQUENCE_REST_T`) `dolly` settles to a constant
 * and `shakeAmp` to 0, so this still has to run every frame to keep the
 * canvas's off-centre framing correct as the panel resizes, even though
 * nothing is animating.
 */
export function updateAssembleFrustum(
  rig: CameraRig,
  stage: StageRect,
  viewWidth: number,
  viewHeight: number,
  dolly: number,
  shakeAmp: number,
  clockS: number,
  /** The idle word's own X/Y (section 4's `A`/`E`) — the dolly pulls the
   * camera back toward the word's own idle sway, not a fixed point. */
  wordIdleX: number,
  wordIdleY: number
): void {
  const u = rig.distance
  const oneMinusK = 1 - dolly
  rig.camera.position.set(
    wordIdleX * oneMinusK + Math.sin(91 * clockS) * shakeAmp,
    wordIdleY * oneMinusK + Math.cos(77 * clockS) * shakeAmp,
    u * dolly
  )
  rig.camera.rotation.set(0, 0, 0)

  const centerX = stage.left + stage.width / 2
  const centerY = stage.top + stage.height / 2
  const near = 0.04 * u
  const far = 4 * u
  const invU = near / u
  rig.camera.near = near
  rig.camera.far = far
  rig.camera.projectionMatrix.makePerspective(
    -centerX * invU,
    (viewWidth - centerX) * invU,
    centerY * invU,
    (centerY - viewHeight) * invU,
    near,
    far
  )
  rig.camera.projectionMatrixInverse.copy(rig.camera.projectionMatrix).invert()
}
