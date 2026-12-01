import type { Point } from '../../src/input/camera'

export interface VoronoiCell {
  /** The cell's outline, clipped to the rectangle. */
  polygon: [number, number][]
  /** Indexes of the sites whose cells share an edge of at least MIN_SHARED_EDGE with this one. */
  neighbors: number[]
}

/** Cells that share less than this length of border don't count as neighbors. */
const MIN_SHARED_EDGE = 1
/** Vertices of different cells closer than this are the same Voronoi vertex, computed twice. */
const SAME_VERTEX = 1e-6

/** One polygon vertex, with the site whose bisector made the edge that starts at it (-1: the rectangle). */
interface Vertex {
  x: number
  y: number
  edge: number
}

/**
 * The Voronoi cell of every site, clipped to the rectangle (0, 0)-(width, height). Cell `i` belongs to site
 * `i`. Each cell starts as the rectangle and is clipped by the perpendicular bisector with every other site
 * (Sutherland-Hodgman). Vertices that several cells share come out with identical coordinates.
 */
export function voronoiCells(
  sites: readonly Point[],
  width: number,
  height: number,
): VoronoiCell[] {
  const raw = sites.map((site, i) => {
    let cell: Vertex[] = [
      { x: 0, y: 0, edge: -1 },
      { x: width, y: 0, edge: -1 },
      { x: width, y: height, edge: -1 },
      { x: 0, y: height, edge: -1 },
    ]
    sites.forEach((other, k) => {
      if (k !== i) cell = clipByBisector(cell, site, other, k)
    })
    return cell
  })

  snapSharedVertices(raw)
  // A clip through an existing vertex can repeat it; drop the zero-length edge that starts at the copy.
  const cells = raw.map((cell) =>
    cell.filter((v, n) => {
      const next = cell[(n + 1) % cell.length]!
      return v.x !== next.x || v.y !== next.y
    }),
  )

  const touching = cells.map((cell) => {
    const found = new Set<number>()
    cell.forEach((v, n) => {
      const next = cell[(n + 1) % cell.length]!
      if (v.edge >= 0 && Math.hypot(next.x - v.x, next.y - v.y) >= MIN_SHARED_EDGE)
        found.add(v.edge)
    })
    return found
  })

  return cells.map((cell, i) => ({
    polygon: cell.map((v): [number, number] => [v.x, v.y]),
    // Both cells must see the shared edge, so float noise on a borderline length can't make it one-sided.
    neighbors: [...touching[i]!].filter((j) => touching[j]!.has(i)).sort((a, b) => a - b),
  }))
}

/** Keeps the part of a convex polygon nearer `site` than `other`. New edges are labeled `otherIndex`. */
function clipByBisector(cell: Vertex[], site: Point, other: Point, otherIndex: number): Vertex[] {
  const nx = other.x - site.x
  const ny = other.y - site.y
  const mx = (site.x + other.x) / 2
  const my = (site.y + other.y) / 2
  // Positive: on the other site's side of the bisector.
  const side = (v: Vertex) => (v.x - mx) * nx + (v.y - my) * ny
  const out: Vertex[] = []
  cell.forEach((a, n) => {
    const b = cell[(n + 1) % cell.length]!
    const sa = side(a)
    const sb = side(b)
    if (sa <= 0) out.push(a)
    if (sa <= 0 !== sb <= 0) {
      const t = sa / (sa - sb)
      const crossing = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      // Leaving the kept side, the new edge runs along the bisector; entering it, along a's old edge.
      out.push({ ...crossing, edge: sa <= 0 ? otherIndex : a.edge })
    }
  })
  return out
}

/** Gives every group of near-identical vertices, across all cells, the coordinates of its first member. */
function snapSharedVertices(cells: Vertex[][]): void {
  const canonical: Vertex[] = []
  for (const cell of cells) {
    for (const v of cell) {
      const match = canonical.find(
        (c) => Math.abs(c.x - v.x) < SAME_VERTEX && Math.abs(c.y - v.y) < SAME_VERTEX,
      )
      if (match) {
        v.x = match.x
        v.y = match.y
      } else canonical.push(v)
    }
  }
}
