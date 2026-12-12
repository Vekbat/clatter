import { HEIGHT, WIDTH, contain, distance, local, piece, shapes, snaphole } from '../sim/model'
import type { End, Material, Point, Shape, Size } from '../sim/model'
import { anchor, hinge, resolve, tether } from '../sim/actions'
import type { Workshop } from '../sim/workshop'
import { button, selectMaterial, selectTool } from './tray'
import type { Tool } from './tray'
import type { Scene } from './scene'
import { linkAt } from './target'

const isShape = (t: Tool): t is Shape => (shapes as readonly string[]).includes(t)
const inside = (p: Point) => p.x >= 0 && p.x <= WIDTH && p.y >= 0 && p.y <= HEIGHT

type Gesture =
  | { type: 'tray'; shape: Shape; start: Point; moved: boolean }
  | { type: 'place'; shape: Shape }
  | { type: 'grab' }
  | { type: 'shift'; id: number; offset: Point; start: Point }
  | { type: 'attach'; start: Point; second: boolean }
  | { type: 'tap' }

export class Input {
  tool: Tool = 'hand'
  material: Material = 'wood'
  size: Size = 1
  degrees = 0
  private first?: End
  private pointer?: number
  private gesture?: Gesture
  private hover?: Point
  private padding = 0
  disabled = false
  constructor(private game: Workshop, private scene: Scene, private refresh: () => void, private tip: (s: string) => void) {
    const board = scene.canvas
    for (const el of document.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
      const tool = el.dataset.tool as Tool
      if (isShape(tool)) {
        el.onpointerdown = e => {
          if (this.disabled || !e.isPrimary || e.button !== 0 || this.gesture) return
          this.abort()
          this.pointer = e.pointerId
          el.setPointerCapture(e.pointerId)
          this.gesture = { type: 'tray', shape: tool, start: this.scene.position(e), moved: false }
          selectTool(tool)
          this.refresh()
        }
        el.onclick = e => { if (!e.detail) this.choose(tool) }
      } else el.onclick = () => this.choose(tool)
    }
    for (const el of document.querySelectorAll<HTMLButtonElement>('[data-mat]')) el.onclick = () => {
      this.material = el.dataset.mat as Material
      selectMaterial(this.material, this.angle)
      this.refresh()
    }
    for (const el of document.querySelectorAll<HTMLButtonElement>('[data-size]')) el.onclick = () => {
      this.size = Number(el.dataset.size) as Size
      for (const other of document.querySelectorAll('[data-size]')) other.setAttribute('aria-pressed', String(el === other))
      this.refresh()
    }
    button('rotate').onclick = e => this.rotate(e.shiftKey ? -1 : 1)
    board.onpointerdown = e => this.down(e)
    board.onpointerleave = () => { if (!this.gesture) { this.hover = undefined; this.preview() } }
    document.addEventListener('pointermove', e => this.move(e))
    document.addEventListener('pointerup', e => this.up(e))
    document.addEventListener('pointercancel', e => {
      if (e.pointerId === this.pointer) this.abort()
    })
    window.addEventListener('blur', () => this.abort())
  }
  private get sim() { return this.game.sim }
  private get angle() { return this.degrees * Math.PI / 180 }
  get busy() { return !!this.gesture }
  get dragging() { return this.gesture?.type === 'tray' ? this.gesture.shape : undefined }
  get joining() { return !!this.first }
  rotate(dir = 1) {
    this.degrees = (this.degrees + dir * 15 + 360) % 360
    button('rotate').querySelector('span')!.innerText = this.degrees + '°'
    selectMaterial(this.material, this.angle)
    this.preview()
  }
  choose(tool: Tool) {
    this.abort()
    this.tool = tool
    selectTool(tool)
    this.scene.canvas.style.cursor = tool === 'hand' ? 'grab' : 'crosshair'
    this.refresh()
  }
  abort(rollback = false) {
    if (this.gesture?.type === 'grab' && this.sim.pull) {
      if (rollback) this.game.cancelGrab()
      else this.game.edit({kind: 'release'})
    }
    if (this.dragging) selectTool(this.tool)
    this.pointer = this.gesture = this.first = this.hover = undefined
    this.scene.guide = undefined
    this.refresh()
  }
  private create(shape: Shape, at: Point) {
    const peg = shape === 'peg'
    const p = piece(this.sim.next, shape, peg ? 'wood' : this.material, peg ? 1 : this.size,
      at.x, at.y, peg ? 0 : this.angle)
    return { ...p, ...contain(at, p, p.angle) }
  }
  private place(shape: Shape, at: Point) {
    const p = this.create(shape, at)
    if (p.shape === 'peg' && [...this.sim.bodies.values()].some(b =>
      b.part.shape === 'peg' && distance(p, b.pose) < 0.1)) {
      this.tip('There’s already a peg in this hole.')
      return
    }
    if (!this.game.edit({kind: 'add', piece: p})) this.tip('The board is full. Erase a piece to add another.')
  }
  private endpoint(p: Point) {
    const b = this.sim.at(p, this.padding)[0]
    if (!b) return anchor(p)
    if (b.part.shape === 'peg') return { id: b.part.id, x: 0, y: 0 }
    return anchor(b.rigid.collider(0).projectPoint(p, true)?.point ?? p, b)
  }
  private down(e: PointerEvent) {
    if (this.disabled || this.gesture || !e.isPrimary || e.button !== 0) return
    e.preventDefault()
    this.scene.canvas.setPointerCapture(e.pointerId)
    this.pointer = e.pointerId
    const p = this.scene.position(e)
    this.hover = p
    this.padding = e.pointerType === 'touch' ? Math.min(0.27, 80 / this.scene.canvas.clientWidth) : 0
    const hits = this.sim.at(p, this.padding), b = hits[0]
    const game = this.game
    this.gesture = { type: 'tap' }
    if (isShape(this.tool)) this.gesture = { type: 'place', shape: this.tool }
    else switch (this.tool) {
      case 'hand':
        if (!b) break
        if (b.part.fixed) {
          this.tip(b.part.shape === 'peg' ? 'Pegs stay in their holes. The eraser removes them.' : 'Use Freeze again to release this piece.')
          break
        }
        if (game.paused) {
          if ([...this.sim.connectors.values()].some(j => j.kind === 'pin' && [j.a.id, j.b.id].includes(b.part.id))) {
            this.tip('Press play to swing this piece, or erase the pin first.')
            break
          }
          this.gesture = { type: 'shift', id: b.part.id, offset: {x: p.x - b.pose.x, y: p.y - b.pose.y}, start: p }
        } else {
          this.gesture = { type: 'grab' }
          game.edit({ kind: 'grab', pull: { id: b.part.id, anchor: local(p, b.pose), target: p } })
        }
        break
      case 'freeze':
        if (b && b.part.shape !== 'peg') game.edit({kind: 'freeze', id: b.part.id})
        else this.tip('Choose a piece to lock or release.')
        break
      case 'eraser': {
        const id = linkAt(this.sim, p, this.padding)?.id ?? b?.part.id
        if (id) game.edit({kind: 'erase', id})
        break
      }
      case 'bang': game.edit({kind: 'bang', at: p}); break
      case 'pin': {
        const pin = hinge(this.sim, p, hits)
        if (!pin) this.tip('Tap a piece to hinge it to the board.')
        else if (!game.edit({kind: 'join', link: pin})) this.tip('The board has too many connectors.')
        break
      }
      case 'rope': case 'spring': {
        this.gesture = { type: 'attach', start: p, second: !!this.first }
        this.first ??= this.endpoint(p)
        break
      }
    }
    this.preview()
  }
  private move(e: PointerEvent) {
    if (this.disabled || !e.isPrimary || (this.gesture ? this.pointer !== e.pointerId : e.target !== this.scene.canvas)) return
    const p = this.scene.position(e)
    if (!this.gesture) this.padding = 0
    this.hover = inside(p) ? p : undefined
    const g = this.gesture
    if (g?.type === 'tray' && distance(p, g.start) > 0.11) g.moved = true
    if (g?.type === 'grab') this.game.edit({kind: 'drag', to: contain(p, this.sim.bodies.get(this.sim.pull!.id)!.part, 0)})
    this.preview()
  }
  private up(e: PointerEvent) {
    if (e.pointerId !== this.pointer || !this.gesture) return
    const g = this.gesture, p = this.scene.position(e)
    if (g.type === 'tray') selectTool(this.tool)
    this.pointer = this.gesture = this.hover = undefined
    if (g.type === 'grab') this.game.edit({kind: 'release'})
    else if (g.type === 'tray' && !g.moved && !inside(p)) this.choose(g.shape)
    else if (inside(p)) {
      if (g.type === 'tray' || g.type === 'place') this.place(g.shape, p)
      else if (g.type === 'shift' && distance(p, g.start) > 0.025) {
        this.game.edit({kind: 'move', id: g.id, to: this.moved(g, p)})
      } else if (g.type === 'attach' && this.first && (g.second || distance(p, g.start) > 0.16)) {
        const link = tether(this.sim, this.tool === 'rope' ? 'rope' : 'spring', this.first, this.endpoint(p))
        if (link && !this.game.edit({kind: 'join', link})) this.tip('The board has too many connectors.')
        if (!link) this.tip('Pick two different ends.')
        this.first = undefined
      }
    } else this.first = undefined
    this.preview()
  }
  private moved(g: Extract<Gesture, {type: 'shift'}>, p: Point) {
    const b = this.sim.bodies.get(g.id)!
    return contain({ x: p.x - g.offset.x, y: p.y - g.offset.y }, b.part, b.pose.angle)
  }
  preview() {
    this.updateGuide()
    this.refresh()
  }
  updateGuide() {
    const p = this.hover, g = this.gesture
    this.scene.guide = undefined
    if (!p) {
      if (this.first) this.scene.guide = { dot: resolve(this.sim, this.first) }
      return
    }
    if (g?.type === 'shift') {
      const b = this.sim.bodies.get(g.id)!
      this.scene.guide = { moving: g.id, piece: { ...b.part, ...b.pose, ...this.moved(g,p), vx: 0, vy: 0, spin: 0 } }
      return
    }
    if (g?.type === 'tap' || g?.type === 'grab') return
    const t = g?.type === 'tray' || g?.type === 'place' ? g.shape : this.tool
    if (isShape(t)) {
      const obj = this.create(t, p)
      this.scene.guide = { piece: obj, point: t === 'peg' ? obj : undefined, radius: 0.265 }
    } else if (t === 'rope' || t === 'spring') {
      const b = this.endpoint(p)
      this.scene.guide = { dot: this.first && resolve(this.sim, this.first), point: resolve(this.sim, b),
        link: this.first && tether(this.sim, t, this.first, b) }
    } else if (t === 'pin') {
      const hits = this.sim.at(p, this.padding)
      const link = hinge(this.sim, p, hits)
      this.scene.guide = { link, point: link ? resolve(this.sim, link.a) : snaphole(p), highlight: hits[0]?.part.id }
    } else if (t === 'bang') this.scene.guide = { point: p, radius: 0.45 }
    else if (t !== 'hand') {
      const link = t === 'eraser' ? linkAt(this.sim, p, this.padding) : undefined
      this.scene.guide = { point: link ? p : undefined, highlight: link ? undefined : this.sim.at(p)[0]?.part.id }
    }
  }
}
