import { dimensions, seeded } from '../sim/model'
import type { Design, Material, Point } from '../sim/model'

export type Pen = CanvasRenderingContext2D
export const TAU = Math.PI * 2
export const inks = {
  wood:   { face: '#efae55', edge: '#b36129', side: '#c77431', lip: '#ffd891' },
  rubber: { face: '#ef5845', edge: '#b53429', side: '#c03b2b', lip: '#ff9074' },
  steel:  { face: '#8299b1', edge: '#405975', side: '#536d89', lip: '#dceaf4' },
  ice:    { face: 'rgba(45,196,246,.255)', edge: '#398caa', side: 'transparent', lip: '#f8ffff' },
}

export function circle(c: Pen, x: number, y: number, radius: number, color: string) {
  c.beginPath(); c.arc(x, y, radius, 0, TAU); c.fillStyle = color; c.fill()
}
export function line(c: Pen, color: string, width: number) {
  c.strokeStyle = color; c.lineWidth = width; c.stroke()
}

export function path(d: Design) {
  const p = new Path2D()
  const { w, h } = dimensions(d)
  const x = w / 2, y = h / 2
  const r = d.material === 'rubber' ? (d.shape === 'block' ? 0.21 : 0.34) : d.material === 'ice' ? 0.095 : 0.066
  if (d.shape === 'ball' || d.shape === 'peg') p.arc(0, 0, x, 0, TAU)
  else if (d.shape === 'wedge') {
    const b = y * r * (d.material === 'rubber' ? 1.1 : 1)
    p.moveTo(-x, -y + b * 2)
    p.quadraticCurveTo(-x, -y, -x + b * 1.8, -y + b * 1.8 * y / x)
    p.lineTo(x - b * 3.5, y - b * 3.5 * y / x)
    p.quadraticCurveTo(x, y, x - b * 3.5, y)
    p.lineTo(-x + b, y); p.quadraticCurveTo(-x, y, -x, y - b)
    p.closePath()
  } else p.roundRect(-x, -y, w, h, h * r)
  return p
}

// A few flowing growth lines bend around a knot. All dimensions here are
// relative to the face so the marks are legible on the small tray pieces too.
function grain(c: Pen, d: Design, w: number, h: number, variant: number) {
  const plank = d.shape === 'plank'
  const knotX = (d.shape === 'wedge' ? -0.23 : variant ? 0.18 : -0.12) * w
  const knotY = (d.shape === 'wedge' ? 0.24 : variant ? -0.08 : 0.08) * h
  const thick = Math.min(0.021, Math.max(0.013, h * 0.03))
  const rand = seeded(51 + variant * 133 + d.size * 37)
  const gap = plank ? h / 3.1 : h / 5.4
  const radius = plank ? 0.21 * h : 0.155 * h
  c.lineCap = 'round'
  for (let i = -4; i <= 4; i++) {
    const y = knotY + gap * (i + 0.5)
    if (Math.abs(y) > h * 0.64) continue
    const dir = i >= 0 ? 1 : -1
    const bend = radius * dir * (Math.abs(i + 0.5) < 1 ? 0.99 : 0.48)
    const a = (0.12 + rand() * 0.19) * w
    const b = (0.09 + rand() * 0.12) * w
    const start = -w * (rand() > 0.45 ? 0.62 : 0.3 + rand() * 0.12)
    const end = w * (rand() > 0.5 ? 0.6 : 0.27 + rand() * 0.15)
    c.beginPath(); c.moveTo(start, y - gap * 0.3)
    c.bezierCurveTo(start + w * 0.28, y + gap * 0.48, knotX - a, y, knotX, y + bend)
    c.bezierCurveTo(knotX + b, y + bend, end - b, y - gap * 0.5, end, y + gap * 0.18)
    line(c, i % 3 === 0 ? '#ffdb8f' : '#c77b32b0', thick)
  }
  c.beginPath()
  c.ellipse(knotX, knotY, Math.min(0.115 * w, 0.23 * h), 0.07 * h, -0.04, 0, TAU)
  line(c, '#c97c35da', thick)
  if (plank) {
    c.beginPath(); c.moveTo(-0.52 * w, 0.07 * h)
    c.quadraticCurveTo(-w * 0.38, h * 0.12, -w * 0.28, -h * 0.04)
    line(c, '#c47630b8', thick)
  }
}

function pattern(c: Pen, d: Design, w: number, h: number, variant: number) {
  const m = d.material
  if (d.shape === 'peg') {
    circle(c, 0, 0, w * 0.44, '#ffca75')
    c.beginPath(); c.arc(-0.014, 0.008, w * 0.28, -2.8, 1.8)
    line(c, '#ca8339', 0.014)
    c.beginPath(); c.arc(-0.01, 0.01, w * 0.135, 1, 5.6)
    line(c, '#df9546', 0.016)
  } else if (m === 'wood') grain(c, d, w, h, variant)
  else if (m === 'steel') {
    // A single satin stripe. Its direction rotates with the metal.
    c.save()
    c.transform(1, 0, -0.63, 1, -w * 0.08, 0)
    c.fillStyle = '#bdd1e1'
    c.fillRect(-w * 0.13, -h, w * 0.29, 2 * h)
    c.fillStyle = '#dbe8f4'; c.fillRect(-w * 0.13, -h, w * 0.031, h * 2)
    c.restore()
  } else if (m === 'ice') {
    c.save(); c.scale(w, h)
    c.fillStyle = '#e7fdff39'
    for (const [x, y, u, v, s, t] of [
      [-0.5, -0.5, -0.06, -0.49, -0.47, 0.21],
      [0.5, 0.51, 0.5, -0.25, -0.09, 0.51],
      [-0.37, 0.45, -0.23, 0.15, -0.03, 0.48],
    ]) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.lineTo(s, t); c.fill()
    }
    c.restore()
  }
}

// Make the soft shadow and the two layers of each toy once per scale.
// A cached layer is rotated in place, but its offset stays in screen space.
function makeSprite(d: Design, scale: number, variant: number) {
  const { w, h } = dimensions(d)
  const p = path(d), colors = inks[d.material]
  const pad = 0.26
  const width = Math.ceil((w + 2 * pad) * scale), height = Math.ceil((h + 2 * pad) * scale)
  function layer() {
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const c = canvas.getContext('2d')!
    c.setTransform(scale, 0, 0, scale, width / 2, height / 2)
    c.lineJoin = c.lineCap = 'round'
    return c
  }
  const shade = layer(), side = layer(), face = layer()
  shade.fillStyle = '#283328'
  shade.shadowBlur = scale * 0.115
  shade.shadowColor = '#263326'
  shade.shadowOffsetX = width * 2
  shade.save(); shade.translate(-2 * width / scale, 0); shade.fill(p); shade.restore()
  shade.shadowBlur = 0; shade.shadowOffsetX = 0
  if (d.material === 'ice') { shade.globalCompositeOperation = 'destination-out'; shade.fill(p) }
  side.fillStyle = colors.side; side.fill(p)
  side.strokeStyle = colors.edge; side.lineWidth = Math.max(0.013, 0.85 / scale); side.stroke(p)
  face.fillStyle = colors.face; face.fill(p)
  face.save()
  face.clip(p)
  pattern(face, d, w, h, variant)
  face.strokeStyle = colors.lip
  face.lineWidth = Math.min(h * 0.2, d.material === 'ice' ? 0.097 : 0.069)
  face.globalAlpha = d.material === 'rubber' ? 0.13 : 0.93
  face.stroke(p)
  face.restore()
  face.strokeStyle = colors.edge; face.lineWidth = Math.max(d.material === 'ice' ? 0.021 : 0.014, 0.83 / scale)
  face.stroke(p)
  return { layers: [shade.canvas, side.canvas, face.canvas], w: width / scale, h: height / scale }
}

export class Paint {
  private cache = new Map<string, ReturnType<typeof makeSprite>>()
  constructor(readonly scale: number, private thumbnail = false) {}
  draw(c: Pen, d: Design, p: Point, angle = 0, lift = false, variant = 0) {
    variant = d.material === 'wood' ? variant % 2 : 0
    const key = d.material + d.shape + d.size + variant
    let sprite = this.cache.get(key)
    if (!sprite) {
      sprite = makeSprite(d, this.scale, variant)
      this.cache.set(key, sprite)
    }
    const { w, h, layers } = sprite
    const deep = d.shape === 'peg' ? 0.063 : d.size === 0 ? 0.036 : 0.052
    const offset = lift ? 0.29 : d.shape === 'peg' ? 0.13 : 0.102
    const a = c.globalAlpha
    if (this.thumbnail && d.shape === 'peg') {
      circle(c, p.x + 0.043, p.y + 0.058, 0.205, '#45301644')
    } else {
      c.save()
      c.translate(p.x + offset * 0.78, p.y + offset)
      c.rotate(angle)
      c.globalAlpha = a * (lift ? 0.29 : 0.34)
      c.drawImage(layers[0], -w / 2, -h / 2, w, h)
      c.restore()
    }
    c.save()
    if (d.shape === 'peg') {
      // The sleeve is concentric with the wall hole. The dowel projects out.
      circle(c, p.x, p.y + 0.012, 0.201, '#f2f1df')
      circle(c, p.x, p.y, 0.196, '#586e63')
      circle(c, p.x, p.y, 0.166, '#2e443b')
      c.translate(p.x, p.y)
      c.scale(0.67, 0.67)
      c.drawImage(layers[1], -w / 2, -h / 2 + 0.018, w, h)
      c.drawImage(layers[2], -w / 2 - 0.016, -h / 2 - 0.021, w, h)
      c.restore()
      return
    }
    c.translate(p.x + deep * 0.46, p.y + deep * 0.75); c.rotate(angle)
    c.globalAlpha = a * (d.material === 'ice' ? 0.7 : 1)
    c.drawImage(layers[1], -w / 2, -h / 2, w, h)
    c.restore()
    c.save()
    c.translate(p.x - deep * 0.13, p.y - deep * 0.25); c.rotate(angle)
    c.drawImage(layers[2], -w / 2, -h / 2, w, h)
    c.restore()
  }
}

export function swatch(c: Pen, m: Material, shape: Design['shape'], scale: number, angle: number) {
  const d: Design = { material: m, shape, size: 1 }
  new Paint(scale, true).draw(c, d, { x: 0, y: 0 }, angle)
  if (m === 'ice') {
    c.save(); c.rotate(angle)
    c.strokeStyle = '#458ba6'; c.lineWidth = 4.5 / scale; c.stroke(path(d))
    c.restore()
  }
}
