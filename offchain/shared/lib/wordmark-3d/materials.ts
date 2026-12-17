import { type Color, MeshPhysicalMaterial, Vector4 } from "three"
import { IRIDESCENCE_IOR, IRIDESCENCE_THICKNESS_RANGE, LOOK } from "./constants"
import type { WordmarkPalette } from "./palette"

export interface WordmarkMaterialSet {
  /** index 0 = caps, index 1 = walls — matches ExtrudeGeometry's groups. */
  bright: [MeshPhysicalMaterial, MeshPhysicalMaterial]
  dim: [MeshPhysicalMaterial, MeshPhysicalMaterial]
}

/** Section 6.2's `v()` factory, inlined — a single `MeshPhysicalMaterial`
 * with the reference's fixed clearcoat/iridescence IOR settings. `flatShading`,
 * `side` and `emissive` are left at their defaults, matching the reference. */
function makeMaterial(
  color: Color,
  roughness: number,
  envMapIntensity: number,
  iridescence: number
) {
  return new MeshPhysicalMaterial({
    color,
    metalness: 1,
    roughness,
    envMapIntensity,
    clearcoat: LOOK.clearcoat,
    clearcoatRoughness: LOOK.clearcoatRoughness,
    iridescence,
    iridescenceIOR: IRIDESCENCE_IOR,
    iridescenceThicknessRange: IRIDESCENCE_THICKNESS_RANGE,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  })
}

/** Builds the four `MeshPhysicalMaterial`s — {bright, dim} x {cap, wall} —
 * from the `platinum` LOOKS entry (section 6.2). `tint`/`sideTint` are both
 * `"platinum"` for this look, so bright cap and bright wall share a colour
 * and only differ in roughness/envMapIntensity; `dim` is the same colour
 * scaled by `dimFactor` with roughness bumped by 0.04, same as the reference. */
export function createMaterials(palette: WordmarkPalette): WordmarkMaterialSet {
  const tint = palette.platinum
  const [roughCap, roughWall] = LOOK.roughness
  const [envCap, envWall, envDimCap, envDimWall] = LOOK.env
  const dimColor = tint.clone().multiplyScalar(LOOK.dimFactor)

  const bright: [MeshPhysicalMaterial, MeshPhysicalMaterial] = [
    makeMaterial(tint, roughCap, envCap, LOOK.iridescence.base),
    makeMaterial(tint, roughWall, envWall, LOOK.iridescence.base),
  ]
  const dim: [MeshPhysicalMaterial, MeshPhysicalMaterial] = [
    makeMaterial(dimColor, roughCap + 0.04, envDimCap, LOOK.iridescence.dimBase),
    makeMaterial(dimColor, roughWall + 0.04, envDimWall, LOOK.iridescence.dimBase),
  ]

  return { bright, dim }
}

export function disposeMaterials(set: WordmarkMaterialSet): void {
  for (const m of [...set.bright, ...set.dim]) m.dispose()
}

// -- The lens (section 8.1), verbatim ---------------------------------------
// `uLens` = (centre.xy device px, GL origin, radius px, rim px); `uLensTime`
// feeds the three-harmonic wobble. Consumed by shard-material-injection.ts,
// which also owns the shard skinning + edge pulse + G-buffer overrides that
// ship alongside the lens on every one of these four materials.
export const LENS_GLSL = /* glsl */ `
uniform vec4 uLens;
uniform float uLensTime;
float lensEdge(vec2 frag) {
  vec2 d = frag - uLens.xy;
  float a = atan(d.y, d.x);
  float w = 0.085 * sin(a * 3.0 + uLensTime * 1.7)
          + 0.055 * sin(a * 5.0 - uLensTime * 2.3)
          + 0.035 * sin(a * 8.0 + uLensTime * 3.1);
  return length(d) - uLens.z * (1.0 + w);
}
`

export interface LensUniforms {
  uLens: { value: Vector4 }
  uLensTime: { value: number }
}

/** Shared by every lens-carrying material so `wordmark-scene.ts` only has to
 * update one object per frame; each material's own `onBeforeCompile` points
 * its uniforms at the same instance. */
export function createLensUniforms(): LensUniforms {
  return { uLens: { value: new Vector4(0, 0, 0, 0) }, uLensTime: { value: 0 } }
}
