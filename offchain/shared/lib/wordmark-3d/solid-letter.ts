import { type BufferGeometry, ExtrudeGeometry, Float32BufferAttribute } from "three"
import { BEVEL, CREASE_ANGLE, CURVE_SEGMENTS, EXTRUDE_DEPTH } from "./constants"
import type { LetterFrame } from "./letter-frames"
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js"

const EXTRUDE_SETTINGS = {
  depth: EXTRUDE_DEPTH,
  curveSegments: CURVE_SEGMENTS,
  bevelEnabled: true,
  bevelThickness: BEVEL.thickness,
  bevelSize: BEVEL.size,
  bevelOffset: -BEVEL.size,
  bevelSegments: BEVEL.segments,
  // `steps` left unset — three.js defaults to 1, matching the reference.
}

/**
 * Builds one letter as a single solid extruded mesh — section 2.3's
 * `buildLetters()`, not the fracture pipeline. The rest-only render path
 * uses this, not `fractureLetter()`: see fracture.ts's header for why the
 * shard geometry is kept in the tree but not wired here.
 *
 * The shard material (shard-material-injection.ts) still expects
 * `aShard`/`aCut`/`aEdgeU` attributes and a `uShardTex` lookup — this emits
 * a geometry-with-no-shards story for that same material, rather than
 * forking a second, shard-free material variant: every vertex gets the
 * *same* `aShard` row (this letter's own global row — one letter == one
 * row — in a texture sized to the letter count, not a shard count), so the
 * shard skinning collapses to the one shared identity pose and the letter
 * renders as the single solid it is.
 */
export function buildSolidLetter(frame: LetterFrame, shardRow: number): BufferGeometry {
  const shapes = [frame.shape]
  const geometry = new ExtrudeGeometry(shapes, EXTRUDE_SETTINGS)

  toCreasedNormals(geometry, CREASE_ANGLE)
  forceCapNormalsToZ(geometry)

  // Centre on this glyph's own bbox (matching fracture's letter-local
  // space) and push back by half the depth, same as section 2.3.
  geometry.translate(-frame.center.x, -frame.center.y, -EXTRUDE_DEPTH / 2)

  attachShardAttributes(geometry, shardRow)
  return geometry
}

/** Group 0 of an ExtrudeGeometry is its caps (front+back); group 1 is the
 * bevel+side walls. Pin the caps' normals to flat ±Z so the strips studio's
 * crisp face bands (section 5.3) read as hard-edged rectangles, not as a
 * gradient across the bevel's rounding — same reasoning as the fracture
 * geometry's flat cap normals, ported here since ExtrudeGeometry's own
 * bevel curvature would otherwise leave the caps' corner vertices tilted. */
function forceCapNormalsToZ(geometry: BufferGeometry): void {
  const capGroup = geometry.groups.find((g) => g.materialIndex === 0)
  if (!capGroup) return
  const normal = geometry.getAttribute("normal")
  const position = geometry.getAttribute("position")
  const end = Math.min(capGroup.start + capGroup.count, normal.count)
  for (let i = capGroup.start; i < end; i++) {
    const z = position.getZ(i) > EXTRUDE_DEPTH / 2 ? 1 : -1
    normal.setXYZ(i, 0, 0, z)
  }
  normal.needsUpdate = true
}

/** `aShard`/`aCut` are uniform across the whole letter (one shard texture
 * row, never cut). `aEdgeU` only matters on the wall/bevel group — it's a
 * cheap angle-around-centre parametrisation (not true arc length, same
 * caveat as the fracture geometry's own running-index version) so the
 * travelling edge-pulse still reads as motion around the glyph's own rim
 * instead of flashing on and off everywhere at once. */
function attachShardAttributes(geometry: BufferGeometry, shardRow: number): void {
  const position = geometry.getAttribute("position")
  const wallGroup = geometry.groups.find((g) => g.materialIndex === 1)
  const count = position.count
  const aShard = new Float32Array(count).fill(shardRow)
  const aCut = new Float32Array(count) // all zero
  const aEdgeU = new Float32Array(count) // all zero by default (caps)

  if (wallGroup) {
    const end = Math.min(wallGroup.start + wallGroup.count, count)
    for (let i = wallGroup.start; i < end; i++) {
      const angle = Math.atan2(position.getY(i), position.getX(i))
      aEdgeU[i] = angle / (2 * Math.PI) + 0.5
    }
  }

  geometry.setAttribute("aShard", new Float32BufferAttribute(aShard, 1))
  geometry.setAttribute("aCut", new Float32BufferAttribute(aCut, 1))
  geometry.setAttribute("aEdgeU", new Float32BufferAttribute(aEdgeU, 1))
}
