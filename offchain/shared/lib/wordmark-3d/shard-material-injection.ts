import type { MeshPhysicalMaterial, Texture } from "three"
import { LENS_GLSL, type LensUniforms } from "./materials"

export interface EdgeUniforms {
  uEdgePhase: { value: number }
  uEdgeAmount: { value: number }
  uEdgeTail: { value: number }
  uEdgeHead: { value: number }
  uPost: { value: number }
}

export interface MaskUniforms {
  uMaskBox: { value: { x: number; y: number } }
  uMaskAmount: { value: number }
  uClipY: { value: number }
}

export interface ShardMaterialContext {
  isWall: boolean
  /** 1 for the bright material pair, 0 for dim — the G-buffer's `uTone`. */
  tone: number
  halfDepth: number
  shardTexture: Texture
  lens: LensUniforms
  edge: EdgeUniforms
  mask: MaskUniforms
}

/**
 * The full per-material injection this port's shards need, merging:
 * - section 11.3's shard skinning (vertex: uShardTex/shardRotate) and
 *   G-buffer override (fragment: the `uPost > 0.5` branch, verbatim) —
 *   applies identically to cap and wall materials.
 * - section 8.3's lens cut — cap and wall differ here (hard discard vs.
 *   half-depth-only discard).
 *
 * The reference builds these as two separate `onBeforeCompile` calls (lens
 * on the base material, shard skinning layered on once it's `.clone()`d for
 * the shard pass) that necessarily compose, because both target
 * `#include <dithering_fragment>`; three.js only keeps one
 * `onBeforeCompile` per material, so the second call's `.replace()` would
 * silently no-op against a string the first call already consumed. This
 * does the same composition explicitly, as one function, so there is only
 * ever one edit per anchor.
 */
export function attachShardMaterial(
  material: MeshPhysicalMaterial,
  ctx: ShardMaterialContext
): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, ctx.lens, ctx.edge, ctx.mask, {
      uShardTex: { value: ctx.shardTexture },
      uTone: { value: ctx.tone },
    })

    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying float vLensZ;\nvoid main() {")
      .replace(
        "#include <common>",
        `#include <common>
attribute float aShard;
attribute float aCut;
uniform highp sampler2D uShardTex;
varying float vShardAlpha;
attribute float aEdgeU;
varying float vEdgeU;
varying float vRim;
vec3 shardRotate(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}`
      )
      .replace(
        "#include <beginnormal_vertex>",
        `int shardRow = int(aShard + 0.5);
vec4 shardPos = texelFetch(uShardTex, ivec2(0, shardRow), 0);
vec4 shardQuat = texelFetch(uShardTex, ivec2(1, shardRow), 0);
vec4 shardMisc = texelFetch(uShardTex, ivec2(2, shardRow), 0);
vShardAlpha = shardMisc.x;
vec3 objectNormal = shardRotate(shardQuat, normal);
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 shardLocal = position * (shardPos.w * (1.0 + 0.003 * shardMisc.y));
shardLocal *= 1.0 - step(0.999, shardMisc.y) * step(0.5, aCut);
vec3 transformed = shardRotate(shardQuat, shardLocal) + shardPos.xyz;
vEdgeU = aEdgeU;
vRim = 1.0 - abs(normal.z);`
      )
      .replace("#include <project_vertex>", "vLensZ = transformed.z;\n#include <project_vertex>")

    const lensCutFragment = ctx.isWall
      ? `if (uLens.z > 0.5 && vLensZ < ${ctx.halfDepth.toFixed(1)} && lensEdge(gl_FragCoord.xy) < 0.0) discard;`
      : `float lensD = uLens.z > 0.5 ? lensEdge(gl_FragCoord.xy) : 1e6;\n  if (lensD < 0.0) discard;`
    // Cap and wall both declare vLensZ (the shard-space Z the vertex stage
    // now writes), even though only the wall branch above reads it.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `${LENS_GLSL}
varying float vLensZ;
uniform vec2 uMaskBox;
uniform float uMaskAmount;
uniform float uClipY;
uniform float uEdgePhase;
uniform float uEdgeAmount;
uniform float uEdgeTail;
uniform float uEdgeHead;
uniform float uPost;
uniform float uTone;
varying float vShardAlpha;
varying float vEdgeU;
varying float vRim;
float gEdge = 0.0;
void main() {
  ${lensCutFragment}`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
{
  float d = fract(uEdgePhase - 2.0 * vEdgeU);
  float tail = exp(-d / uEdgeTail);
  float head = exp(-(1.0 - d) / uEdgeHead);
  float pulse = max(tail, head);
  float rimMask = smoothstep(0.05, 0.22, vRim);
  totalEmissiveRadiance += vec3(1.0) * rimMask * pulse * uEdgeAmount;
  gEdge = rimMask * pulse;
}`
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
  gl_FragColor.a *= vShardAlpha;
  float maskRel = (uMaskBox.x - gl_FragCoord.y) / max(uMaskBox.x - uMaskBox.y, 1.0);
  float maskA = mix(1.0, mix(1.0, 0.35, clamp((maskRel - 0.62) / 0.38, 0.0, 1.0)), uMaskAmount);
  maskA *= 1.0 - uMaskAmount * (1.0 - step(uClipY, gl_FragCoord.y));
  gl_FragColor.a *= maskA;
  if (uPost > 0.5) {
    float postShade = clamp(normalize(normal).z, 0.0, 0.998);
    float postWall = step(0.5, vRim);
    gl_FragColor = vec4(uTone * 4.0 + postWall * 2.0 + postShade, gEdge, vViewPosition.z, diffuseColor.a * vShardAlpha);
  }`
      )
  }
  material.customProgramCacheKey = () => (ctx.isWall ? "wordmark-shard-side" : "wordmark-shard-cap")
}
