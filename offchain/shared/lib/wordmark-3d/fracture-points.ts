import { FRACTURE } from "./constants"
import { mulberry32 } from "./mulberry32"
import { type Pt, insetPoint, minDistanceToContours, pointInShape, signedArea } from "./polygon-2d"

/** Small helper, used only while building the triangulation's point set. */
export function triangleArea(a: Pt, b: Pt, c: Pt): number {
  return Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2
}

export function normalizeWinding(contour: Pt[], wantCcw: boolean): Pt[] {
  const isCcw = signedArea(contour) > 0
  return isCcw === wantCcw ? contour : [...contour].reverse()
}

/** The inset ring (section 2.4): contour points pushed inward, rejected if
 * too close to an edge or to each other. */
export function collectInsetPoints(
  outerResampled: Pt[],
  holesResampled: Pt[][],
  allContours: Pt[][]
): Pt[] {
  const accepted: Pt[] = []
  const tryAccept = (p: Pt) => {
    if (minDistanceToContours(p, allContours) < FRACTURE.minPointEdgeDistance) return
    for (const q of accepted) {
      if (Math.hypot(p.x - q.x, p.y - q.y) < FRACTURE.minPointPointDistance) return
    }
    accepted.push(p)
  }
  // insetPoint's edgeNormal is the raw left-hand normal of each directed
  // edge. For a CCW contour that already points into the solid (outer); for
  // a CW contour (holes) it points away from the hole's own interior, which
  // is also into the solid. Both want sign +1 — neither needs flipping.
  for (let i = 0; i < outerResampled.length; i++)
    tryAccept(insetPoint(outerResampled, i, FRACTURE.insetDistance, 1))
  for (const hole of holesResampled) {
    for (let i = 0; i < hole.length; i++) tryAccept(insetPoint(hole, i, FRACTURE.insetDistance, 1))
  }
  return accepted
}

/** The jittered interior lattice (section 2.4), rejected near any contour. */
export function collectGridPoints(
  outer: Pt[],
  holes: Pt[][],
  allContours: Pt[][],
  seed: number
): Pt[] {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const p of outer) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const rnd = mulberry32(seed ^ 0x517cc1b7)
  const pitch = FRACTURE.gridPitch
  const points: Pt[] = []
  for (let y = minY - FRACTURE.gridOriginOffset; y < maxY + pitch; y += pitch) {
    for (let x = minX - FRACTURE.gridOriginOffset; x < maxX + pitch; x += pitch) {
      const jx = x + FRACTURE.gridOriginOffset + (rnd() - 0.5) * FRACTURE.gridJitter * 2
      const jy = y + FRACTURE.gridOriginOffset + (rnd() - 0.5) * FRACTURE.gridJitter * 2
      const p = { x: jx, y: jy }
      if (!pointInShape(p, outer, holes)) continue
      if (minDistanceToContours(p, allContours) < FRACTURE.gridEdgeClearance) continue
      points.push(p)
    }
  }
  return points
}
