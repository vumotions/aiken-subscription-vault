import { BufferGeometry } from "three"
import { delaunayTriangulate } from "./delaunay-2d"
import { FRACTURE } from "./constants"
import { clusterTriangles, extrudeShards } from "./fracture-shards"
import {
  collectGridPoints,
  collectInsetPoints,
  normalizeWinding,
  triangleArea,
} from "./fracture-points"
import { type Pt, pointInShape, resampleClosed } from "./polygon-2d"
import type { LetterFrame } from "./letter-frames"

/**
 * NOT IN THE RENDER PATH. `wordmark-scene.ts` builds solid letters
 * (solid-letter.ts) for the rest-only pose this component ships, not
 * fractured ones — at rest a correctly assembled fracture is geometrically
 * identical to the whole letter, so every seam the fracture geometry draws
 * is an artefact of this decomposition the reference never shows (its own
 * assemble play is unreachable in its shipped code, and this build parks at
 * rest permanently — see assemble-sequence.ts's header). This file, along
 * with fracture-points.ts, fracture-shards.ts and delaunay-2d.ts, is kept
 * for a *future* assemble play (shards actually flying in and snapping
 * home) that would need exactly this shard decomposition — do not wire it
 * into the rest path, and do not delete it looking for dead code.
 */

export interface FracturedLetter {
  geometry: BufferGeometry
  shardCount: number
  /** One THREE.Vector2-shaped seam midpoint per shard that rolled the
   * `seamGlintProbability` (section 2.4) — a future glint pass can spawn a
   * particle at each, in this letter's own local space. */
  glintSeams: { x: number; y: number; z: number }[]
}

/**
 * Fractures one glyph's shape into shards and extrudes every shard straight
 * along Z (section 2.4 + the shard skinning in section 11.3). The actual
 * point collection lives in fracture-points.ts and the triangle clustering +
 * geometry build in fracture-shards.ts; this is just the pipeline that
 * strings them together.
 *
 * Deviations from the shipped algorithm, and why:
 * - The reference legalises an initial triangulation with up to
 *   `40 * triCount` edge flips to reach Delaunay-ness; this triangulates the
 *   same contour+interior point set directly with Bowyer-Watson
 *   (delaunay-2d.ts) — same destination, different route (see that file's
 *   header).
 * - Shards are clusters of Delaunay triangles grown from farthest-point
 *   seeds (a Voronoi-like partition over triangle centroids), not the
 *   reference's own undocumented clustering step — the brief's own source
 *   extract calls their generator "Voronoi-ish", and this is exactly that:
 *   a Voronoi partition of the triangulation, just not necessarily grown by
 *   their particular method.
 * - No bevel on the shard walls (the reference's letters are beveled via
 *   ExtrudeGeometry's bevelThickness/bevelSize). The post pass overwrites
 *   every shard's PBR shading with a flat fill + stroke composite (section
 *   0.1) — the bevel's main payoff, a rounded specular highlight, is
 *   discarded by that pass before it ever reaches the screen, so skipping
 *   it costs no visible fidelity here.
 * - No depth-split shards (`aCut`, 75% probability in the reference). The
 *   depth split only ever shows while a shard is mid-flight; this component
 *   ships only the settled/rest pose (see assemble-sequence.ts's header —
 *   the reference itself never reaches anything else), where every
 *   depth-split vertex collapses back to zero by the shipped vertex formula
 *   anyway. The `aCut` attribute is still emitted (always 0) so the shard
 *   material's vertex injection, ported verbatim in materials.ts, has
 *   something valid to read.
 *
 * `shardIndexOffset` makes every shard's `aShard` attribute a row into one
 * *global* `uShardTex` spanning the whole word (matching the reference's own
 * flat shard array, read elsewhere as `this.shards.homes[3*e]`) rather than
 * a per-letter-local index. This matters beyond addressing: the four
 * cap/wall materials are each a single shared `MeshPhysicalMaterial`
 * instance across every letter (same colour, same look), so their
 * `onBeforeCompile`-injected `uShardTex` uniform is also shared — every mesh
 * using that material reads the *same* texture, so it has to be one texture
 * addressed globally, not eleven different ones only the last assignment
 * would actually take effect.
 */
export function fractureLetter(
  frame: LetterFrame,
  globalShardSeed: number,
  shardIndexOffset: number
): FracturedLetter {
  const divisions = 24
  const extracted = frame.shape.extractPoints(divisions)
  const outer: Pt[] = extracted.shape.map((v) => ({
    x: v.x - frame.center.x,
    y: v.y - frame.center.y,
  }))
  const holes: Pt[][] = extracted.holes.map((h) =>
    h.map((v) => ({ x: v.x - frame.center.x, y: v.y - frame.center.y }))
  )

  // Outer contour must be CCW and holes CW for the inset sign below to push
  // every contour inward, regardless of how SVGLoader wound this glyph.
  const outerCcw = normalizeWinding(outer, true)
  const holesCw = holes.map((h) => normalizeWinding(h, false))

  const outerResampled = resampleClosed(outerCcw, FRACTURE.resampleStep)
  const holesResampled = holesCw.map((h) => resampleClosed(h, FRACTURE.resampleStep))
  const allContours = [outerResampled, ...holesResampled]

  const insetPts = collectInsetPoints(outerResampled, holesResampled, allContours)
  const gridPts = collectGridPoints(outerCcw, holesCw, allContours, globalShardSeed)

  const triPoints: Pt[] = [...outerResampled, ...holesResampled.flat(), ...insetPts, ...gridPts]
  const triangles = delaunayTriangulate(triPoints)
    .map(([a, b, c]): [number, number, number] => [a, b, c])
    .filter(([a, b, c]) => {
      const pa = triPoints[a]!,
        pb = triPoints[b]!,
        pc = triPoints[c]!
      const centroid = { x: (pa.x + pb.x + pc.x) / 3, y: (pa.y + pb.y + pc.y) / 3 }
      return pointInShape(centroid, outerCcw, holesCw)
    })

  if (triangles.length === 0) {
    return { geometry: new BufferGeometry(), shardCount: 0, glintSeams: [] }
  }

  const netArea = triangles.reduce(
    (sum, [a, b, c]) => sum + triangleArea(triPoints[a]!, triPoints[b]!, triPoints[c]!),
    0
  )
  const cellCount = Math.max(2, Math.round(netArea / FRACTURE.targetAreaPerShard))
  const shardOf = clusterTriangles(triangles, triPoints, cellCount, globalShardSeed)

  return extrudeShards(triPoints, triangles, shardOf, cellCount, globalShardSeed, shardIndexOffset)
}
