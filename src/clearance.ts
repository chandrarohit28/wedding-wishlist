import type { Point, Footprint } from './types'
import { crosses, inside } from './floor'

export type Piece = { id: string; name: string; position: Point; footprint: Footprint; capacity?: number }
export type Room = { width: number; depth: number; outline: Point[]; pieces: Piece[] }

function polygon({ footprint: f, position }: Piece) {
  const angle = f.angle * Math.PI / 180
  const c = Math.cos(angle), s = Math.sin(angle)
  const points = f.shape === 'round' || f.shape === 'oval'
    ? Array.from({length: 64}, (_,i) => [Math.cos(i*Math.PI/32), Math.sin(i*Math.PI/32)])
    : [[-1,-1],[1,-1],[1,1],[-1,1]]
  return points.map(([u,v]) => {
    const x = u * f.width / 2, y = v * f.depth / 2
    return { x: position.x + x*c - y*s, y: position.y + y*c + x*s }
  })
}

function distance(p: Point, a: Point, b: Point) {
  const dx = b.x-a.x, dy = b.y-a.y
  const t = Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.y-a.y)*dy) / (dx*dx + dy*dy)))
  return Math.hypot(p.x-a.x-t*dx, p.y-a.y-t*dy)
}

function gap(a: Point[], b: Point[]) {
  if (inside(a,b[0]) || inside(b,a[0])) return 0
  let best = Infinity
  for (let i=0; i<a.length; i++) {
    const p = a[i], q = a[(i+1)%a.length]
    for (let j=0; j<b.length; j++) {
      const r = b[j], s = b[(j+1)%b.length]
      if (crosses(p,q,r,s)) return 0
      best = Math.min(best,distance(p,r,s),distance(r,p,q))
    }
  }
  return best
}

export function inspectRoom({outline, pieces}: Room, target: number) {
  const issues: { kind: 'outside'|'overlap'|'narrow'; items: Piece[]; space?: number }[] = []
  const polygons = pieces.map(polygon)
  const allowance = (piece: Piece) => piece.capacity ? .5 : 0
  pieces.forEach((piece,i) => {
    const shape = polygons[i]
    // A wall through a recessed corner can cut a table even if its vertices fit.
    if (shape.some((p,k) => !inside(outline,p) || outline.some((a,j) =>
      crosses(p,shape[(k+1)%shape.length],a,outline[(j+1)%outline.length])))) {
      issues.push({kind:'outside',items:[piece]})
    }
    for (let j=0; j<i; j++) {
      const other = pieces[j]
      const radius = (p: Piece) => Math.hypot(p.footprint.width,p.footprint.depth)/2 + allowance(p)
      if (Math.hypot(piece.position.x-other.position.x,piece.position.y-other.position.y) >
        radius(piece)+radius(other)+target) continue
      const separation = gap(shape,polygons[j])
      const space = Math.max(0,separation-allowance(piece)-allowance(other))
      const items = [other,piece]
      if (separation < .00001) issues.push({kind:'overlap',items})
      else if ((piece.capacity || other.capacity) && space < target-.00001) issues.push({kind:'narrow',items,space})
    }
  })
  return issues
}
