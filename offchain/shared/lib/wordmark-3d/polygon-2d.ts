/** Small 2D polygon helpers shared by the fracture generator. All contours
 * are plain arrays of `{x, y}`, not THREE.Vector2, so this stays usable from
 * a plain worker-free module with no three.js dependency. */
export interface Pt {
  x: number
  y: number
}

/** Resamples a closed polyline so no edge exceeds `maxLen` (section 2.4's
 * "contour resample step", 17 units). */
export function resampleClosed(points: Pt[], maxLen: number): Pt[] {
  const out: Pt[] = []
  const n = points.length
  for (let i = 0; i < n; i++) {
    const a = points[i]!
    const b = points[(i + 1) % n]!
    out.push(a)
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const steps = Math.floor(len / maxLen)
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1)
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
  }
  return out
}

/** Even-odd point-in-polygon-with-holes test: inside the outer contour and
 * not inside any hole. */
export function pointInShape(p: Pt, outer: Pt[], holes: Pt[][]): boolean {
  if (!rayCast(p, outer)) return false
  for (const hole of holes) if (rayCast(p, hole)) return false
  return true
}

function rayCast(p: Pt, poly: Pt[]): boolean {
  let inside = false
  const n = poly.length
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = poly[i]!,
      b = poly[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  let t = lenSq > 1e-9 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq : 0
  t = Math.max(0, Math.min(1, t))
  const cx = a.x + dx * t,
    cy = a.y + dy * t
  return Math.hypot(p.x - cx, p.y - cy)
}

/** Minimum distance from `p` to any edge of any contour in `contours`. */
export function minDistanceToContours(p: Pt, contours: Pt[][]): number {
  let min = Infinity
  for (const contour of contours) {
    const n = contour.length
    for (let i = 0, j = n - 1; i < n; j = i++) {
      min = Math.min(min, distToSegment(p, contour[i]!, contour[j]!))
    }
  }
  return min
}

/** Inward mitre normal at point `i` of a closed, resampled contour —
 * averages the two adjacent edges' normals, matching how a stroke's inner
 * offset is usually built. Positive `sign` is "inward" for a CCW outer
 * contour / "outward" for CW; callers pass the sign that makes the result
 * actually point into the shape for that contour's winding. */
export function insetPoint(contour: Pt[], i: number, distance: number, sign: 1 | -1): Pt {
  const n = contour.length
  const prev = contour[(i - 1 + n) % n]!
  const cur = contour[i]!
  const next = contour[(i + 1) % n]!

  const n1 = edgeNormal(prev, cur)
  const n2 = edgeNormal(cur, next)
  let nx = n1.x + n2.x
  let ny = n1.y + n2.y
  const len = Math.hypot(nx, ny)
  if (len > 1e-6) {
    nx /= len
    ny /= len
  }
  return { x: cur.x + nx * distance * sign, y: cur.y + ny * distance * sign }
}

function edgeNormal(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  // Left-hand normal of the edge direction.
  return { x: -dy / len, y: dx / len }
}

/** Signed area — positive for CCW, negative for CW (shoelace formula). */
export function signedArea(contour: Pt[]): number {
  let area = 0
  const n = contour.length
  for (let i = 0, j = n - 1; i < n; j = i++) {
    area += contour[j]!.x * contour[i]!.y - contour[i]!.x * contour[j]!.y
  }
  return area / 2
}
