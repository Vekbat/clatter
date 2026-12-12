import R from '@dimforge/rapier2d-compat'
import { DT, HEIGHT, WIDTH, clamp, dimensions, global, local, properties } from './model'
import type { Edit } from './actions'
import type { Board, Connector, Part, Piece, Point, Pose } from './model'

export const ready = R.init()
export type Body = { part: Part; rigid: R.RigidBody; pose: Pose; prior: Pose }
export type Pull = { id: number; anchor: Point; target: Point }

// Topology is shared until an edit. Only numeric handles survive a world restore.
type Layout = {
  name: string; next: number; wall: number
  parts: { part: Part; handle: number }[]
  links: [Connector, number | undefined][]
}
export type Snapshot = {
  bytes: Uint8Array; frame: number; layout: Layout; pull?: Pull; poses: Pose[]
}

function collider(part: Part) {
  const { w, h } = dimensions(part)
  const x = w / 2, y = h / 2
  const mat = properties[part.material]
  const desc = part.shape === 'ball' || part.shape === 'peg'
    ? R.ColliderDesc.ball(x)
    : part.shape === 'wedge'
      ? R.ColliderDesc.triangle({ x: -x, y: -y }, { x: x, y }, { x: -x, y })
      : R.ColliderDesc.cuboid(x, y)
  // A wedge's origin lies exactly on the sloped face. A quarter-millimetre
  // contact skin keeps the solver's resting tolerance inside the board.
  if (part.shape === 'wedge') desc.setContactSkin(0.00025)
  return desc.setDensity(mat.density).setFriction(mat.friction).setRestitution(mat.bounce)
    .setRestitutionCombineRule(R.CoefficientCombineRule.Max)
    .setFrictionCombineRule(part.material === 'ice' ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Average)
    .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
}

function readPose(rigid: R.RigidBody): Pose {
  const { x, y } = rigid.translation()
  return { x, y, angle: rigid.rotation() }
}

export function interpolate(b: Body, alpha: number): Pose {
  const a = b.prior, z = b.pose
  if (a === z || alpha === 1) return z
  let delta = z.angle - a.angle
  if (delta > Math.PI) delta -= 2 * Math.PI
  if (delta < -Math.PI) delta += 2 * Math.PI
  return { x: a.x + alpha * (z.x - a.x), y: a.y + alpha * (z.y - a.y), angle: a.angle + alpha * delta }
}

export class Simulation {
  world: R.World
  bodies = new Map<number, Body>()
  connectors = new Map<number, Connector>()
  private joints = new Map<number, number>()
  private layout?: Layout
  private wall: R.RigidBody
  name: string
  next = 1
  frame = 0
  pull?: Pull
  readonly queue = new R.EventQueue(true)

  constructor(board: Board) {
    this.name = board.name
    this.world = new R.World({ x: 0, y: board.gravity ? 9.81 : 0 })
    this.world.timestep = DT
    this.world.numSolverIterations = 8
    this.world.maxCcdSubsteps = 3
    this.world.integrationParameters.normalizedAllowedLinearError = 0.0001
    this.world.integrationParameters.contact_natural_frequency = 155
    // A separate empty body anchors wall joints. Disabling linked contact
    // must never disable collisions with the four border colliders.
    this.wall = this.world.createRigidBody(R.RigidBodyDesc.fixed())
    for (const [x, y, hx, hy] of [
      [WIDTH / 2, -0.5, WIDTH / 2 + 1, 0.5], [WIDTH / 2, HEIGHT + 0.5, WIDTH / 2 + 1, 0.5],
      [-0.5, HEIGHT / 2, 0.5, HEIGHT / 2], [WIDTH + 0.5, HEIGHT / 2, 0.5, HEIGHT / 2],
    ]) {
      this.world.createCollider(R.ColliderDesc.cuboid(hx, hy).setTranslation(x, y).setFriction(0.68))
    }
    for (const p of board.pieces) this.add(p)
    for (const link of board.connectors) this.join(link)
  }
  get gravity() { return this.world.gravity.y !== 0 }
  private add(p: Piece) {
    this.layout = undefined
    const { id, size, material, shape, fixed } = p
    const part = { id, size, material, shape, fixed }
    const desc = (fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic())
      .setTranslation(p.x, p.y).setRotation(p.angle).setLinvel(p.vx, p.vy).setAngvel(p.spin)
      .setAngularDamping(0.12).setCcdEnabled(true)
    const rigid = this.world.createRigidBody(desc)
    this.world.createCollider(collider(part), rigid)
    const pose = { x: p.x, y: p.y, angle: p.angle }
    this.bodies.set(id, { part, rigid, pose, prior: pose })
    this.next = Math.max(this.next, id + 1)
  }
  private join(link: Connector) {
    this.layout = undefined
    this.next = Math.max(this.next, link.id + 1)
    const { a, b, kind, length } = link
    this.connectors.set(link.id, link)
    if (!a.id && !b.id) return // Twine strung between two wall holes.
    const bodyA = a.id ? this.bodies.get(a.id)!.rigid : this.wall
    const bodyB = b.id ? this.bodies.get(b.id)!.rigid : this.wall
    const m = Math.max(0.18, Math.min(bodyA.mass() || Infinity, bodyB.mass() || Infinity, 5))
    const data = kind === 'pin' ? R.JointData.revolute(a, b)
      : kind === 'rope' ? R.JointData.rope(length, a, b)
        : R.JointData.spring(length, 45 * m, 1.25 * m, a, b)
    const joint = this.world.createImpulseJoint(data, bodyA, bodyB, true)
    if (kind === 'pin') joint.setContactsEnabled(false)
    this.joints.set(link.id, joint.handle)
  }
  private erase(id: number) {
    this.layout = undefined
    const body = this.bodies.get(id)
    if (body) {
      for (const j of this.connectors.values()) if (j.a.id === id || j.b.id === id) this.erase(j.id)
      if (this.pull?.id === id) this.pull = undefined
      this.world.removeRigidBody(body.rigid)
      this.bodies.delete(id)
    } else {
      const handle = this.joints.get(id)
      if (handle !== undefined) this.world.removeImpulseJoint(this.world.getImpulseJoint(handle), true)
      this.joints.delete(id)
      this.connectors.delete(id)
    }
  }
  private bang(p: Point) {
    for (const { rigid, part } of this.bodies.values()) {
      if (part.fixed) continue
      const center = rigid.worldCom()
      const x = center.x - p.x, y = center.y - p.y
      const d = Math.hypot(x, y)
      if (d > 3.9) continue
      const m = rigid.mass()
      const speed = 14 * (1 - d / 3.9) ** 1.4 / clamp(Math.sqrt(m), 0.85, 2.1)
      const f = speed * m
      const impulse = d < 0.04 ? { x: 0, y: -f } : { x: x / d * f, y: y / d * f }
      rigid.applyImpulseAtPoint(impulse, { x: center.x + 0.045, y: center.y - 0.023 }, true)
    }
  }
  apply(edit: Edit) {
    switch (edit.kind) {
      case 'add': this.add(edit.piece); break
      case 'join': this.join(edit.link); break
      case 'erase': this.erase(edit.id); break
      case 'gravity':
        this.world.gravity = { x: 0, y: this.gravity ? 0 : 9.81 }
        for (const b of this.bodies.values()) if (!b.part.fixed) b.rigid.wakeUp()
        break
      case 'freeze': {
        const b = this.bodies.get(edit.id)
        if (!b || b.part.shape === 'peg') return
        this.layout = undefined
        const fixed = !b.part.fixed
        b.part = { ...b.part, fixed }
        b.rigid.setLinvel({ x: 0, y: 0 }, true)
        b.rigid.setAngvel(0, true)
        b.rigid.setBodyType(fixed ? R.RigidBodyType.Fixed : R.RigidBodyType.Dynamic, true)
        b.prior = b.pose
        break
      }
      case 'move': {
        // Paused layout edit. Live grabs always go through tug().
        const b = this.bodies.get(edit.id)!
        b.rigid.setTranslation(edit.to, true)
        b.rigid.setLinvel({ x: 0, y: 0 }, true)
        b.rigid.setAngvel(0, true)
        this.world.propagateModifiedBodyPositionsToColliders()
        b.prior = b.pose = readPose(b.rigid)
        break
      }
      case 'bang': this.bang(edit.at); break
      case 'grab': this.pull = edit.pull; break
      case 'drag': if (this.pull) this.pull = { ...this.pull, target: edit.to }; break
      case 'release': this.pull = undefined; break
    }
  }
  snapshot(): Snapshot {
    this.layout ??= {
      name: this.name, next: this.next, wall: this.wall.handle,
      parts: Array.from(this.bodies.values(), b => ({ part: b.part, handle: b.rigid.handle })),
      links: Array.from(this.connectors.values(), j => [j, this.joints.get(j.id)]),
    }
    return { bytes: this.world.takeSnapshot(), frame: this.frame, layout: this.layout,
      pull: this.pull, poses: Array.from(this.bodies.values(), b => b.pose) }
  }
  restore(s: Snapshot) {
    const nextWorld = R.World.restoreSnapshot(s.bytes)
    this.world.free()
    this.world = nextWorld
    this.queue.clear()
    this.frame = s.frame
    this.layout = s.layout
    this.name = s.layout.name
    this.next = s.layout.next
    this.wall = nextWorld.getRigidBody(s.layout.wall)
    this.pull = s.pull
    this.bodies.clear()
    this.joints.clear()
    this.connectors.clear()
    s.layout.parts.forEach(({ part, handle }, i) => {
      const pose = s.poses[i]
      this.bodies.set(part.id, { part, rigid: nextWorld.getRigidBody(handle), pose, prior: pose })
    })
    for (const [link, handle] of s.layout.links) {
      this.connectors.set(link.id, link)
      if (handle !== undefined) this.joints.set(link.id, handle)
    }
  }
  board(): Board {
    const pieces = Array.from(this.bodies.values(), ({ part, rigid, pose }) => {
      const { x: vx, y: vy } = rigid.linvel()
      return { ...part, ...pose, vx, vy, spin: rigid.angvel() }
    })
    return { version: 1, name: this.name, gravity: this.gravity, pieces, connectors: [...this.connectors.values()] }
  }
  at(p: Point, padding = 0) {
    const hits: Body[] = []
    let near: Body | undefined, best = padding
    for (const b of this.bodies.values()) {
      const { w, h } = dimensions(b.part)
      const reach = (w + h) * 0.5 + padding
      if (Math.abs(p.x - b.pose.x) > reach || Math.abs(p.y - b.pose.y) > reach) continue
      const collider = b.rigid.collider(0)
      if (collider.containsPoint(p)) hits.push(b)
      else if (padding) {
        const q = collider.projectPoint(p, true)?.point
        if (!q) continue
        const d = Math.hypot(p.x - q.x, p.y - q.y)
        if (d < best) { near = b; best = d }
      }
    }
    return hits.length ? hits.reverse() : near ? [near] : []
  }
  grab(b: Body, p: Point) {
    if (!b.part.fixed) this.pull = { id: b.part.id, anchor: local(p, b.pose), target: p }
  }
  private tug({ id, anchor, target }: Pull) {
    const b = this.bodies.get(id)
    if (!b || b.part.fixed) return
    const pos = global(anchor, b.pose)
    // A real grip also resists spin. Solve the 2x2 point-mass matrix so
    // a pull at a thin plank's tip cannot accelerate like a center grab.
    const center = b.rigid.worldCom()
    const rx = pos.x - center.x, ry = pos.y - center.y
    b.rigid.applyTorqueImpulse(-b.rigid.angvel() * b.rigid.principalInertia() * 0.085, true)
    const v = b.rigid.velocityAtPoint(pos)
    const m = b.rigid.mass()
    // A damped spring at the actual grab point. Limit acceleration for small
    // toys and total force for heavy ones. Keep the release velocity intact.
    const ax = (target.x - pos.x) * 330 - 24 * v.x
    const ay = (target.y - pos.y) * 330 - 24 * v.y - this.world.gravity.y
    const ratio = m * b.rigid.invPrincipalInertia()
    const spin = ratio * (rx * ay - ry * ax) / (1 + ratio * (rx * rx + ry * ry))
    const fx = ax + ry * spin, fy = ay - rx * spin
    const limit = clamp(160 / Math.sqrt(m), 46, 180)
    const k = m * DT * Math.min(1, limit / (Math.hypot(fx, fy) || 1))
    b.rigid.applyImpulseAtPoint({ x: fx * k, y: fy * k }, pos, true)
  }
  step() {
    if (this.pull) this.tug(this.pull)
    this.world.step(this.queue)
    this.frame++
    let corrected = false
    for (const b of this.bodies.values()) {
      b.prior = b.pose
      if (b.part.fixed || b.rigid.isSleeping()) continue
      const p = readPose(b.rigid)
      // Extreme initial overlaps can push a centre past the wall despite
      // CCD. Correct only the overrun, never the ordinary Hand trajectory.
      if (p.x < 0 || p.x > WIDTH || p.y < 0 || p.y > HEIGHT) {
        p.x = clamp(p.x, 0, WIDTH)
        p.y = clamp(p.y, 0, HEIGHT)
        b.rigid.setTranslation(p, false)
        corrected = true
      }
      b.pose = p
    }
    if (corrected) this.world.propagateModifiedBodyPositionsToColliders()
  }
  advance(n: number) { for (let i = 0; i < n; i++) this.step() }
  dispose() { this.world.free(); this.queue.free() }
}
