import { DT, HEIGHT, WIDTH, clamp } from './model'
import type { Part, Point } from './model'
import type { Body, Simulation } from './physics'

export type Impact = { at: Point; power: number; pieces: Part[] }
type Motion = { body: Body; vx: number; vy: number; spin: number; mass: number }
type Contact = { seen: number; sounded: number; force: number }
type Candidate = { key: string; a: number; b: number; force: number; normal: Point }

function speed(m: Motion | undefined, at: Point, normal: Point) {
  if (!m) return 0
  const p = m.body.prior
  return (m.vx - (at.y - p.y) * m.spin) * normal.x + (m.vy + (at.x - p.x) * m.spin) * normal.y
}

// Force alone would make an entire tower hum. Remember relative motion
// *before* the solver, and only sound new or sharply rising contacts.
export class ImpactGate {
  private motions = new Map<number, Motion>()
  private contacts = new Map<string, Contact>()
  reset() { this.contacts.clear(); this.motions.clear() }

  before(sim: Simulation) {
    this.motions.clear()
    for (const b of sim.bodies.values()) {
      const v = b.rigid.linvel()
      this.motions.set(b.rigid.collider(0).handle, {
        body: b, vx: v.x, vy: v.y, spin: b.rigid.angvel(), mass: b.part.fixed ? Infinity : b.rigid.mass(),
      })
    }
  }
  after(sim: Simulation) {
    const frame = sim.frame, world = sim.world
    const candidates = new Map<string, Candidate>()
    sim.queue.drainContactForceEvents(event => {
      const a = event.collider1(), b = event.collider2()
      const u = this.motions.get(a), v = this.motions.get(b)
      const i = u?.body.part.id ?? 0, j = v?.body.part.id ?? 0
      const key = i < j ? i + ':' + j : j + ':' + i
      const force = event.totalForceMagnitude()
      const recent = this.contacts.get(key) ?? { seen: -100, sounded: -100, force: 0 }
      const onset = frame - recent.seen > 1 || force > 2.1 * recent.force + 0.3
      recent.seen = frame
      recent.force = force
      this.contacts.set(key, recent)
      if (onset && frame - recent.sounded >= 5 && force > 0.7) {
        const previous = candidates.get(key)
        if (!previous || previous.force < force)
          candidates.set(key, { key, a, b, force, normal: event.maxForceDirection() })
      }
    })
    if (frame % 60 === 0) {
      for (const [key, pair] of this.contacts) if (frame - pair.seen > 15) this.contacts.delete(key)
    }
    const hits: Impact[] = []
    for (const { key, a, b, normal, force } of candidates.values()) {
      const u = this.motions.get(a), v = this.motions.get(b)
      const mass = 1 / (1 / (u?.mass ?? Infinity) + 1 / (v?.mass ?? Infinity))
      if (!Number.isFinite(mass) || force * DT < mass * 0.38) continue
      let point: Point | undefined
      world.contactPair(world.getCollider(a), world.getCollider(b), m => {
        if (m.numSolverContacts()) point = m.solverContactPoint(0) ?? undefined
      })
      const anchor = point ?? u?.body.pose ?? v?.body.pose
      if (!anchor) continue
      const at = { x: clamp(anchor.x, 0, WIDTH), y: clamp(anchor.y, 0, HEIGHT) }
      const va = speed(u, at, normal), vb = speed(v, at, normal)
      const approach = Math.abs(va - vb)
      if (approach < 0.72) continue
      this.contacts.get(key)!.sounded = frame
      const strength = Math.min(approach, force * DT / mass) * mass ** 0.18
      const power = clamp((strength / 11) ** 0.81, 0.04, 1)
      const pieces: Part[] = []
      if (u) pieces.push(u.body.part)
      if (v) {
        if (Math.abs(vb) > Math.abs(va)) pieces.unshift(v.body.part)
        else pieces.push(v.body.part)
      }
      hits.push({ at, power, pieces })
    }
    return hits.sort((a,b) => b.power - a.power).slice(0, 8)
  }
}
