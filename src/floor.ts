import type { Point } from './types'

const points = (...pairs: number[][]): Point[] => pairs.map(([x, y]) => ({ x, y }))
export const shapes = {
  rectangle: points([0,0], [1,0], [1,1], [0,1]),
  L: points([0,0], [.5,0], [.5,.5], [1,.5], [1,1], [0,1]),
  U: points([0,0], [.32,0], [.32,.6], [.68,.6], [.68,0], [1,0], [1,1], [0,1]),
  oval: Array.from({ length: 24 }, (_, i) => ({
    x: .5 + .5 * Math.cos(i * Math.PI / 12), y: .5 + .5 * Math.sin(i * Math.PI / 12),
  })),
}

function turn(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

export function crosses(a: Point, b: Point, c: Point, d: Point) {
  return (['x', 'y'] as const).every(k =>
    Math.max(a[k], b[k]) >= Math.min(c[k], d[k]) && Math.max(c[k], d[k]) >= Math.min(a[k], b[k])
  ) && turn(a,b,c) * turn(a,b,d) <= 0 && turn(c,d,a) * turn(c,d,b) <= 0
}

export function validOutline(path: Point[]) {
  if (!Array.isArray(path) || path.length < 3 || path.length > 100 ||
    !path.every(p => p && [p.x, p.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1))) return false
  let area = 0
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length]
    if (a.x === b.x && a.y === b.y) return false
    area += a.x * b.y - a.y * b.x
    for (let j = i + 2; j < path.length; j++) {
      if (i === 0 && j === path.length - 1) continue
      if (crosses(a, b, path[j], path[(j + 1) % path.length])) return false
    }
  }
  return Math.abs(area) > .0001
}

export function inside(path: Point[], point: Point) {
  let result = false
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length]
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < a.x + (point.y - a.y) * (b.x - a.x) / (b.y - a.y)) result = !result
  }
  return result
}

// Scan horizontal rows, pairing wall crossings so alcoves stay empty.
export function layout(path: Point[], count: number, aspect: number) {
  if (!count) return []
  const ys = path.map(p => p.y)
  const min = Math.min(...ys), height = Math.max(...ys) - min
  const rows = Math.min(count, Math.max(1, Math.round(Math.sqrt(count / aspect))))
  const slots: Point[] = []
  for (let i = 0; i < rows; i++) {
    const middle = min + (i + .5) * height / rows
    // Avoid placing a whole row exactly on an interior horizontal wall.
    const y = ys.includes(middle) ? middle + height / (4 * rows) : middle
    const xs = path.flatMap((a, j) => {
      const b = path[(j + 1) % path.length]
      return (a.y > y) !== (b.y > y) ? [a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y)] : []
    }).sort((a, b) => a - b)
    const n = Math.round(count * (i + 1) / rows) - Math.round(count * i / rows)
    const spans = xs.filter((_, j) => j % 2 === 0).map((x, j) => ({ x, width: xs[2*j + 1] - x }))
    const width = spans.reduce((s, span) => s + span.width, 0)
    for (let j = 0; j < n; j++) {
      let offset = width * (j + .5) / n
      for (const span of spans) {
        if (offset < span.width) {
          slots.push({ x: span.x + offset, y })
          break
        }
        offset -= span.width
      }
    }
  }
  return slots
}
/** Keep hand-placed tables and use the closest free slot for displaced ones. */
export function positions(path: Point[], tables: { position?: Point }[], aspect: number) {
  const slots = layout(path, tables.length, aspect)
  const used = new Set<number>()
  const result = tables.map(({ position }) => {
    if (!position || !inside(path, position)) return
    let nearest = -1
    let distance = Infinity
    slots.forEach((p, index) => {
      if (used.has(index)) return
      const d = Math.hypot((position.x - p.x) * aspect, position.y - p.y)
      if (d < distance) {
        nearest = index
        distance = d
      }
    })
    used.add(nearest)
    return position
  })
  const free = slots.filter((_, index) => !used.has(index))
  let next = 0
  return result.map(p => p ?? free[next++])
}
