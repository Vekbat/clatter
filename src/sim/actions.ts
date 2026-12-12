import { distance, global, local, snaphole } from './model'
import type { Connector, End, Link, Piece, Point } from './model'
import type { Body, Pull, Simulation } from './physics'

export type Edit =
  | { kind: 'add'; piece: Piece }
  | { kind: 'join'; link: Connector }
  | { kind: 'erase' | 'freeze'; id: number }
  | { kind: 'gravity' }
  | { kind: 'bang'; at: Point }
  | { kind: 'move'; id: number; to: Point }
  | { kind: 'grab'; pull: Pull }
  | { kind: 'drag'; to: Point }
  | { kind: 'release' }

export function anchor(p: Point, body?: Body): End {
  return body ? { id: body.part.id, ...local(p, body.pose) } : { id: 0, ...snaphole(p) }
}
export function resolve(sim: Simulation, end: End): Point {
  const body = sim.bodies.get(end.id)
  return body ? global(end, body.pose) : end
}
export function hinge(sim: Simulation, p: Point, hits: Body[]): Connector | undefined {
  const [front, back] = hits.filter(b => b.part.shape !== 'peg')
  if (!front) return
  const a = anchor(p, back)
  // If the nearest hole sits just outside a small piece, attach at its
  // nearest edge so the joint draws the piece into the hole on play.
  const point = back ? p : front.rigid.collider(0).projectPoint(a, true)?.point ?? a
  const b = anchor(point, front)
  return { id: sim.next, kind: 'pin', a, b, length: 0 }
}
export function tether(sim: Simulation, kind: Exclude<Link, 'pin'>, a: End, b: End): Connector | undefined {
  if (a.id && a.id === b.id) return
  const d = distance(resolve(sim, a), resolve(sim, b))
  if (d < 0.12) return
  const length = kind === 'rope' ? d * 1.065 : d * 0.88
  return { id: sim.next, kind, a, b, length }
}
