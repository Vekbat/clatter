import { WIDTH, HEIGHT, distance, dimensions, global } from '../sim/model'
import type { Connector, End, Piece, Point, Pose } from '../sim/model'
import { interpolate } from '../sim/physics'
import type { Simulation } from '../sim/physics'
import { Effects } from './effects'
import { Paint, TAU, circle, line, path } from './paint'
import { coil, lock, pin, rope, wall } from './hardware'

export type Guide = {
  piece?: Piece; moving?: number; highlight?: number
  link?: Connector; dot?: Point; point?: Point; radius?: number
}

export class Scene {
  canvas = document.querySelector<HTMLElement>('#board')!
  private toys = document.querySelector<HTMLCanvasElement>('#toys')!
  private back = document.querySelector<HTMLCanvasElement>('#wall')!
  private c = this.toys.getContext('2d')!
  private paint = new Paint(1)
  guide?: Guide
  effects = new Effects()

  resize() {
    const w = this.canvas.getBoundingClientRect().width
    const scale = Math.max(1, Math.round(w * Math.min(devicePixelRatio, 2.5) / WIDTH))
    if (scale * 1.4 === this.paint.scale) return
    this.back.width = scale * WIDTH; this.back.height = scale * HEIGHT
    this.back.getContext('2d')!.setTransform(scale,0,0,scale,0,0)
    // Draw a little beyond the collision box. Floor contacts keep their
    // bevels, and the shadow can fall on the inner lip of the frame.
    const bleed = Math.ceil(scale * 0.128)
    this.toys.width = this.back.width + 2 * bleed
    this.toys.height = this.back.height + 2 * bleed
    this.toys.style.width = this.toys.width / this.back.width * 100 + '%'
    this.toys.style.height = this.toys.height / this.back.height * 100 + '%'
    this.c.setTransform(scale,0,0,scale,bleed,bleed)
    this.paint = new Paint(scale * 1.4)
    wall(this.back.getContext('2d')!)
  }
  position(e: Pick<PointerEvent, 'clientX' | 'clientY'>) {
    const r = this.canvas.getBoundingClientRect()
    return { x: (e.clientX - r.left) * WIDTH / r.width, y: (e.clientY - r.top) * HEIGHT / r.height }
  }
  draw(sim: Simulation, alpha: number) {
    const c = this.c, guide = this.guide
    c.clearRect(-1, -1, WIDTH + 2, HEIGHT + 2)
    const poses = new Map<number, Pose>()
    for (const b of sim.bodies.values()) {
      const p = interpolate(b, alpha)
      poses.set(b.part.id, p)
      if (sim.pull?.id === b.part.id) continue
      if (guide?.moving === b.part.id) c.globalAlpha = 0.2
      this.paint.draw(c, b.part, p, p.angle, false, b.part.id)
      c.globalAlpha = 1
      if (b.part.fixed && b.part.shape !== 'peg') {
        const { w, h } = dimensions(b.part)
        const stamp = b.part.shape === 'plank' ? { x: -w/2 + h*0.72, y: 0 }
          : b.part.shape === 'wedge' ? { x: -w*0.23, y: h*0.22 } : { x: 0, y: 0 }
        c.save(); c.translate(p.x,p.y); c.rotate(p.angle)
        lock(c,stamp,Math.min(0.165, h*0.39))
        c.restore()
      }
      if (guide?.highlight === b.part.id) {
        c.save(); c.translate(p.x, p.y); c.rotate(p.angle)
        c.lineWidth = 0.048; c.strokeStyle = '#177465'; c.stroke(path(b.part))
        c.restore()
      }
    }
    if (sim.pull) {
      const p = poses.get(sim.pull.id)!
      const part = sim.bodies.get(sim.pull.id)!.part
      const held = global(sim.pull.anchor,p)
      this.paint.draw(c, part, p, p.angle, true, sim.pull.id)
      c.save(); c.translate(p.x,p.y); c.rotate(p.angle)
      const outline = path(part)
      c.lineWidth = 0.095; c.strokeStyle = '#fffef2'; c.stroke(outline)
      c.lineWidth = 0.043; c.strokeStyle = '#176e63'; c.stroke(outline)
      c.restore()
      if (distance(held,sim.pull.target) > 0.17) {
        c.beginPath(); c.moveTo(held.x,held.y); c.lineTo(sim.pull.target.x,sim.pull.target.y)
        line(c,'#176e63a1',0.028)
        circle(c,sim.pull.target.x,sim.pull.target.y,0.055,'#176e63')
      }
    }
    const pos = (e: End) => e.id ? global(e, poses.get(e.id)!) : e
    const hardware = ({a, b, kind, length}: Connector) => {
      const from = pos(a), to = pos(b)
      if (kind === 'pin') pin(c, from)
      else {
        if (kind === 'rope') rope(c, from, to, length)
        else coil(c, from, to, length)
        pin(c, from, 0.103, false); pin(c, to, 0.103, false)
      }
    }
    for (const j of sim.connectors.values()) hardware(j)
    this.effects.draw(c)
    if (!guide) return
    c.save()
    if (guide.piece) {
      const p = guide.piece
      c.save()
      if (sim.gravity && !guide.moving && p.shape !== 'peg') {
        c.beginPath(); c.moveTo(p.x,p.y); c.lineTo(p.x,HEIGHT)
        c.setLineDash([0.085,0.09]); line(c,'#176e63ab',0.025)
      }
      c.globalAlpha = 0.64
      this.paint.draw(c, p, p, p.angle, true, p.id)
      c.globalAlpha = 1
      c.translate(p.x,p.y); c.rotate(p.angle)
      c.setLineDash([0.11,0.06]); c.strokeStyle = '#175b53'; c.lineWidth = 0.036
      c.stroke(path(p))
      c.restore()
    }
    if (guide.link) {
      c.globalAlpha = 0.84
      hardware(guide.link)
    }
    if (guide.dot) circle(c, guide.dot.x, guide.dot.y, 0.105, '#176e63')
    if (guide.point) {
      c.beginPath(); c.arc(guide.point.x, guide.point.y, guide.radius ?? 0.22, 0, TAU)
      line(c, '#fffef6', 0.066); line(c, '#176e63', 0.035)
    }
    c.restore()
  }
}
