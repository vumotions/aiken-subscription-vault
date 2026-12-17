/**
 * A small Bowyer-Watson Delaunay triangulation over a 2D point cloud.
 *
 * The reference's own fracture generator legalises an initial triangulation
 * via up to `40 * triCount` edge flips (section 2.4) to reach a Delaunay
 * triangulation of its contour + interior-grid point set. Bowyer-Watson
 * reaches the *same* Delaunay triangulation of the same point set directly,
 * without a separate legalisation pass — it's a different route to an
 * identical result, not a different result. Point counts here are a few
 * dozen per letter, so the O(n^2) insertion cost is irrelevant.
 */
export interface Point2 {
  x: number
  y: number
}

interface Triangle {
  a: number
  b: number
  c: number
  // Circumcircle, cached at creation.
  cx: number
  cy: number
  r2: number
}

function circumcircle(
  p: Point2,
  q: Point2,
  r: Point2
): { cx: number; cy: number; r2: number } | null {
  const ax = p.x,
    ay = p.y,
    bx = q.x,
    by = q.y,
    cx = r.x,
    cy = r.y
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
  if (Math.abs(d) < 1e-9) return null // degenerate (collinear)
  const ux =
    ((ax * ax + ay * ay) * (by - cy) +
      (bx * bx + by * by) * (cy - ay) +
      (cx * cx + cy * cy) * (ay - by)) /
    d
  const uy =
    ((ax * ax + ay * ay) * (cx - bx) +
      (bx * bx + by * by) * (ax - cx) +
      (cx * cx + cy * cy) * (bx - ax)) /
    d
  const r2 = (ux - ax) * (ux - ax) + (uy - ay) * (uy - ay)
  return { cx: ux, cy: uy, r2 }
}

/** Returns triangles as index triples into `points`. Degenerate / collinear
 * triples are skipped. A large super-triangle bounds the whole point set so
 * the sweep never has to special-case the convex hull. */
export function delaunayTriangulate(points: Point2[]): [number, number, number][] {
  if (points.length < 3) return []

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const dx = maxX - minX || 1
  const dy = maxY - minY || 1
  const deltaMax = Math.max(dx, dy) * 20
  const midX = (minX + maxX) / 2
  const midY = (minY + maxY) / 2

  // Super-triangle vertices live past the real point indices.
  const pts: Point2[] = [
    ...points,
    { x: midX - deltaMax, y: midY - deltaMax },
    { x: midX, y: midY + deltaMax },
    { x: midX + deltaMax, y: midY - deltaMax },
  ]
  const n = points.length
  let triangles: Triangle[] = []
  {
    const cc = circumcircle(pts[n]!, pts[n + 1]!, pts[n + 2]!)!
    triangles.push({ a: n, b: n + 1, c: n + 2, cx: cc.cx, cy: cc.cy, r2: cc.r2 })
  }

  for (let i = 0; i < n; i++) {
    const p = pts[i]!
    const bad: Triangle[] = []
    const good: Triangle[] = []
    for (const t of triangles) {
      const dx2 = p.x - t.cx,
        dy2 = p.y - t.cy
      if (dx2 * dx2 + dy2 * dy2 <= t.r2 + 1e-7) bad.push(t)
      else good.push(t)
    }

    // Boundary of the union of bad triangles = edges that belong to exactly one bad triangle.
    const edgeCount = new Map<string, { a: number; b: number; count: number }>()
    const addEdge = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`
      const existing = edgeCount.get(key)
      if (existing) existing.count++
      else edgeCount.set(key, { a, b, count: 1 })
    }
    for (const t of bad) {
      addEdge(t.a, t.b)
      addEdge(t.b, t.c)
      addEdge(t.c, t.a)
    }

    const newTriangles: Triangle[] = []
    for (const { a, b, count } of edgeCount.values()) {
      if (count !== 1) continue
      const cc = circumcircle(pts[a]!, pts[b]!, p)
      if (!cc) continue
      newTriangles.push({ a, b, c: i, cx: cc.cx, cy: cc.cy, r2: cc.r2 })
    }
    triangles = [...good, ...newTriangles]
  }

  return triangles.filter((t) => t.a < n && t.b < n && t.c < n).map((t) => [t.a, t.b, t.c])
}
