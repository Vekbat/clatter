import { clamp, distance } from '../sim/model'
import type { Connector, Point } from '../sim/model'
import { resolve } from '../sim/actions'
import type { Simulation } from '../sim/physics'
import { sag } from './hardware'

function segment(p: Point, a: Point, b: Point) {
  const x = b.x - a.x, y = b.y - a.y
  const t = clamp(((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1), 0, 1)
  return distance(p, { x: a.x + x * t, y: a.y + y * t })
}

function onLink(sim: Simulation, j: Connector, p: Point, padding: number) {
  const a = resolve(sim, j.a), b = resolve(sim, j.b)
  if (distance(a, p) < 0.17 + padding || distance(b, p) < 0.17 + padding) return true
  if (j.kind === 'pin') return false
  if (j.kind === 'spring') return segment(p, a, b) < 0.17 + padding
  const mid = sag(a, b, j.length)
  let last = a
  for (let i = 1; i <= 20; i++) {
    const t = i / 20, u = 1 - t
    const next = { x: u * u * a.x + 2 * t * u * mid.x + t * t * b.x,
                   y: u * u * a.y + 2 * t * u * mid.y + t * t * b.y }
    if (segment(p, last, next) < 0.088 + padding) return true
    last = next
  }
  return false
}

export function linkAt(sim: Simulation, p: Point, padding = 0) {
  return [...sim.connectors.values()].reverse().find(j => onLink(sim, j, p, padding))
}
