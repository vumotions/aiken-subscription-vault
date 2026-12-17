import { BufferGeometry, Float32BufferAttribute } from "three"
import { EXTRUDE_DEPTH, FRACTURE } from "./constants"
import { mulberry32 } from "./mulberry32"
import type { Pt } from "./polygon-2d"
import type { FracturedLetter } from "./fracture"

const HALF_DEPTH = EXTRUDE_DEPTH / 2

/** Farthest-point-sampled seeds over the triangulation's centroids, then a
 * single nearest-seed assignment pass — a Voronoi partition of the
 * triangulation (see fracture.ts's module doc comment on why this stands in
 * for the reference's own clustering step). */
export function clusterTriangles(
  triangles: [number, number, number][],
  pts: Pt[],
  cellCount: number,
  seed: number
): number[] {
  const centroids = triangles.map(([a, b, c]) => {
    const pa = pts[a]!,
      pb = pts[b]!,
      pc = pts[c]!
    return { x: (pa.x + pb.x + pc.x) / 3, y: (pa.y + pb.y + pc.y) / 3 }
  })
  const rnd = mulberry32(seed)
  const seeds: Pt[] = [centroids[Math.floor(rnd() * centroids.length)]!]
  while (seeds.length < Math.min(cellCount, centroids.length)) {
    let best = -1
    let bestDist = -Infinity
    for (const c of centroids) {
      const d = Math.min(...seeds.map((s) => Math.hypot(c.x - s.x, c.y - s.y)))
      if (d > bestDist) {
        bestDist = d
        best = centroids.indexOf(c)
      }
    }
    seeds.push(centroids[best]!)
  }

  return centroids.map((c) => {
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < seeds.length; i++) {
      const seed2 = seeds[i]!
      const d = Math.hypot(c.x - seed2.x, c.y - seed2.y)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
    return best
  })
}

/** Builds the interleaved cap+wall geometry. Caps are flat at
 * z = ±HALF_DEPTH (group 0); walls run along every triangle edge whose two
 * sides disagree on shard membership — including the shape's own outer
 * silhouette, where there is no "other side" (group 1). `aEdgeU` on wall
 * vertices is a per-shard running index, not true arc length (see
 * fracture.ts's module doc comment) — it only has to vary monotonically for
 * the travelling edge-pulse in materials.ts to read as motion. */
export function extrudeShards(
  pts: Pt[],
  triangles: [number, number, number][],
  shardOf: number[],
  shardCount: number,
  seed: number,
  shardIndexOffset: number
): FracturedLetter {
  const positions: number[] = []
  const normals: number[] = []
  const aShard: number[] = []
  const aCut: number[] = []
  const aEdgeU: number[] = []
  const capIndices: number[] = []
  const wallIndices: number[] = []
  const edgeCursor = new Array<number>(shardCount).fill(0)
  const glintSeams: { x: number; y: number; z: number }[] = []
  // One roll per shard — section 2.4's 34% is "chance a shard emits a
  // glint", not a per-edge chance, which would compound across every
  // boundary edge the shard happens to have.
  const glintRnd = mulberry32(seed ^ 0x2545f491)
  const wantsGlint = Array.from(
    { length: shardCount },
    () => glintRnd() < FRACTURE.seamGlintProbability
  )
  const seamEmitted = new Array<boolean>(shardCount).fill(false)

  const pushVertex = (
    p: Pt,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    shard: number,
    edgeU: number
  ) => {
    positions.push(p.x, p.y, z)
    normals.push(nx, ny, nz)
    aShard.push(shard + shardIndexOffset)
    aCut.push(0)
    aEdgeU.push(edgeU)
    return positions.length / 3 - 1
  }

  // Caps: every kept triangle, once at the front and once (reversed) at the back.
  for (let t = 0; t < triangles.length; t++) {
    const [a, b, c] = triangles[t]!
    const shard = shardOf[t]!
    const pa = pts[a]!,
      pb = pts[b]!,
      pc = pts[c]!
    const frontA = pushVertex(pa, HALF_DEPTH, 0, 0, 1, shard, 0)
    const frontB = pushVertex(pb, HALF_DEPTH, 0, 0, 1, shard, 0)
    const frontC = pushVertex(pc, HALF_DEPTH, 0, 0, 1, shard, 0)
    capIndices.push(frontA, frontB, frontC)

    const backA = pushVertex(pa, -HALF_DEPTH, 0, 0, -1, shard, 0)
    const backB = pushVertex(pb, -HALF_DEPTH, 0, 0, -1, shard, 0)
    const backC = pushVertex(pc, -HALF_DEPTH, 0, 0, -1, shard, 0)
    capIndices.push(backA, backC, backB)
  }

  // Walls: ONLY the shape's own true boundary (no second triangle at all —
  // the outer silhouette, and any hole boundary). An edge between two
  // *different* shards is NOT walled, even though it would be if those
  // shards ever flew apart: at rest every shard sits at the identity pose
  // (see shard-texture.ts), so that wall would be exactly coplanar with,
  // and facing, the same edge's wall on the neighbouring shard — two
  // z-fighting quads the depth buffer resolves inconsistently per pixel.
  // Decode() in the post pass zeroes alpha wherever a wall "wins" that
  // fight (section 11's "walls are out of the drawing"), so those stray
  // wins punched near-random alpha=0 holes along every internal seam —
  // read by `silhouette()` as a stroke and by the fill term as missing
  // coverage. That is the exact "crazed glass" / "fill is too weak" defect:
  // not a shading bug, a topology bug. Caps from different shards are
  // already coplanar at rest, so dropping these walls costs nothing visible
  // and the glyph reads as the solid letter it should be.
  const edgeOwners = new Map<string, { tri: number; a: number; b: number }[]>()
  for (let t = 0; t < triangles.length; t++) {
    const [a, b, c] = triangles[t]!
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as [number, number][]) {
      const key = p < q ? `${p}_${q}` : `${q}_${p}`
      const list = edgeOwners.get(key) ?? []
      list.push({ tri: t, a: p, b: q })
      edgeOwners.set(key, list)
    }
  }

  for (const owners of edgeOwners.values()) {
    // Glint seam bookkeeping only needs *an* edge of the shard, boundary or
    // not, so it runs over every edge regardless of whether a wall follows.
    const first = owners[0]!
    const firstShard = shardOf[first.tri]!
    if (!seamEmitted[firstShard] && wantsGlint[firstShard]) {
      seamEmitted[firstShard] = true
      const pa = pts[first.a]!,
        pb = pts[first.b]!
      glintSeams.push({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, z: 0 })
    }

    if (owners.length !== 1) continue // interior edge — different shards or same shard, neither gets a wall.
    const shard = shardOf[first.tri]!
    const pa = pts[first.a]!,
      pb = pts[first.b]!
    emitWallQuad(pa, pb, shard, edgeCursor, pushVertex, wallIndices)
  }

  // Normalize each shard's running wall-edge counter to (0, 1) — raw integer
  // indices would make `2.0 * vEdgeU` in the shader land on an even integer
  // for every vertex, so `fract(uEdgePhase - 2.0*vEdgeU)` would collapse to
  // the same value everywhere and the pulse would never appear to travel.
  for (let i = 0; i < aEdgeU.length; i++) {
    const total = edgeCursor[aShard[i]! - shardIndexOffset]!
    if (total > 0) aEdgeU[i] = aEdgeU[i]! / total
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3))
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3))
  geometry.setAttribute("aShard", new Float32BufferAttribute(aShard, 1))
  geometry.setAttribute("aCut", new Float32BufferAttribute(aCut, 1))
  geometry.setAttribute("aEdgeU", new Float32BufferAttribute(aEdgeU, 1))
  geometry.setIndex([...capIndices, ...wallIndices])
  geometry.addGroup(0, capIndices.length, 0)
  geometry.addGroup(capIndices.length, wallIndices.length, 1)

  return { geometry, shardCount, glintSeams }
}

function emitWallQuad(
  a: Pt,
  b: Pt,
  shard: number,
  edgeCursor: number[],
  pushVertex: (
    p: Pt,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    shard: number,
    edgeU: number
  ) => number,
  wallIndices: number[]
): void {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = dy / len
  const ny = -dx / len
  const u0 = edgeCursor[shard]!
  edgeCursor[shard] = u0 + 1
  const u1 = edgeCursor[shard]!
  const topA = pushVertex(a, HALF_DEPTH, nx, ny, 0, shard, u0)
  const topB = pushVertex(b, HALF_DEPTH, nx, ny, 0, shard, u1)
  const botB = pushVertex(b, -HALF_DEPTH, nx, ny, 0, shard, u1)
  const botA = pushVertex(a, -HALF_DEPTH, nx, ny, 0, shard, u0)
  wallIndices.push(topA, topB, botB, topA, botB, botA)
}
