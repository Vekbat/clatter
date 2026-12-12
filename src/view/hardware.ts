import { clamp, distance, seeded, WIDTH, HEIGHT } from '../sim/model'
import type { Point } from '../sim/model'
import { circle, line, TAU } from './paint'
import type { Pen } from './paint'

export function wall(c: Pen) {
  const rand = seeded(804)
  c.fillStyle = '#dce6da'
  c.fillRect(0, 0, WIDTH, HEIGHT)
  // Speckles in the paint, only rendered on resize.
  for (let i = 0; i < 29000; i++) {
    c.fillStyle = i % 3 === 0 ? '#73856a16' : '#ffffef34'
    c.fillRect(rand() * WIDTH, rand() * HEIGHT, 0.01 + rand() * 0.026, 0.006 + rand() * 0.015)
  }
  for (let x = 0.5; x < WIDTH; x += 0.5) {
    for (let y = 0.5; y < HEIGHT; y += 0.5) {
      circle(c, x, y + 0.012, 0.054, '#f3f6eb')
      circle(c, x, y - 0.002, 0.047, '#788a7e')
      circle(c, x + 0.003, y + 0.008, 0.039, '#9aaa9f')
    }
  }
  for (const [x, y, w, h] of [[0, 0, 0.17, 0], [0, 0, 0, 0.18], [WIDTH, 0, -0.1, 0], [0, HEIGHT, 0, -0.08]]) {
    const shade = c.createLinearGradient(x, y, x + w, y + h)
    shade.addColorStop(0, x || y ? '#62715c1c' : '#4658494a'); shade.addColorStop(1, '#47584100')
    c.fillStyle = shade
    c.fillRect(x, y, w || WIDTH, h || HEIGHT)
  }
}

export function pin(c: Pen, p: Point, r = 0.139, pivot = true) {
  c.save(); c.translate(p.x, p.y); c.scale(r, r)
  if (!pivot) {
    circle(c, 0.22, 0.31, 1.08, '#26372b55')
    circle(c, 0, 0, 1, '#3e5360')
    circle(c, -0.04, -0.09, 0.76, '#bccbd0')
    circle(c, 0, 0, 0.49, '#38525b')
    c.restore()
    return
  }
  circle(c, 0.22, 0.33, 1.12, '#45301644')
  circle(c, 0.04, 0.12, 1.06, '#76481f')
  circle(c, 0, 0, 1, '#af6e1c')
  circle(c, 0, -0.04, 0.9, '#ffdf81')
  circle(c, 0.04, 0.06, 0.8, '#eeb44c')
  c.beginPath(); c.arc(0, 0, 0.65, -2.96, -1.1)
  c.lineCap = 'round'; line(c, '#fff3ae', 0.16)
  circle(c, 0, 0, 0.55, '#ffe59d')
  circle(c, 0, 0, 0.47, '#79451d')
  circle(c, 0, 0, 0.28, '#dfa844')
  circle(c, -0.06, -0.1, 0.18, '#fff4b6')
  c.restore()
}

export function sag(a: Point, b: Point, length: number) {
  const d = distance(a, b)
  const extra = Math.max(0, length - d - 0.008)
  const depth = Math.min(Math.sqrt(extra * (extra + 2 * d)) * 1.15, 4)
  return { x: (a.x + b.x) / 2 + (d ? depth * Math.abs(a.y - b.y) / d * 0.31 : 0),
           y: (a.y + b.y) / 2 + Math.min(depth, (HEIGHT - Math.max(a.y, b.y)) * 1.4) }
}

export function rope(c: Pen, a: Point, b: Point, length: number) {
  const mid = sag(a, b, length)
  c.save()
  c.lineCap = 'round'
  c.beginPath(); c.moveTo(a.x + 0.045, a.y + 0.065)
  c.quadraticCurveTo(mid.x + 0.045, mid.y + 0.065, b.x + 0.045, b.y + 0.065)
  line(c, '#44341f38', 0.091)
  c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(mid.x, mid.y, b.x, b.y)
  line(c, '#744222', 0.091); line(c, '#c28245', 0.064)
  const n = Math.ceil(Math.max(distance(a, b), length) / 0.083)
  c.beginPath()
  for (let i = 1; i < n; i++) {
    const u = i / n, t = 1 - u
    const x = t * t * a.x + 2 * t * u * mid.x + u * u * b.x
    const y = t * t * a.y + 2 * t * u * mid.y + u * u * b.y
    const angle = Math.atan2(t * (mid.y - a.y) + u * (b.y - mid.y),
                             t * (mid.x - a.x) + u * (b.x - mid.x)) - 0.87
    const dx = Math.cos(angle) * 0.033, dy = Math.sin(angle) * 0.033
    c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy)
  }
  line(c, '#ffe3a9', 0.024)
  c.restore()
}

// Draw one continuous coiled wire. Fixed turn count, variable pitch.
export function coil(c: Pen, a: Point, b: Point, length: number) {
  const d = distance(a, b), n = clamp(Math.round(length * 3.6), 5, 16)
  const lead = Math.min(d / 5, 0.21)
  const stride = (d - lead * 2) / n
  const radius = clamp(0.135 * Math.sqrt(length / Math.max(d, 0.05)), 0.08, 0.17)
  const curve = new Path2D()
  curve.moveTo(0, 0); curve.lineTo(lead, 0)
  for (let i = 0; i < n; i++) {
    const x = lead + i * stride, m = x + stride / 2, end = x + stride
    curve.bezierCurveTo(x + 0.13, -radius * 1.32, m + 0.13, -radius * 1.32, m, 0)
    curve.bezierCurveTo(m - 0.13, radius * 1.32, end - 0.13, radius * 1.32, end, 0)
  }
  curve.lineTo(d, 0)
  for (let i = 0; i < 2; i++) {
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round'
    c.translate(a.x + (i ? 0 : 0.044), a.y + (i ? 0 : 0.06))
    c.rotate(Math.atan2(b.y - a.y, b.x - a.x))
    c.strokeStyle = i ? '#354b5c' : '#35402f44'; c.lineWidth = 0.069; c.stroke(curve)
    if (i) { c.strokeStyle = '#b7cdd4'; c.lineWidth = 0.028; c.stroke(curve) }
    c.restore()
  }
}

// A small two-tone stamp still reads over wood, rubber, ice and steel.
export function lock(c: Pen, p: Point, r = 0.143) {
  c.save()
  c.translate(p.x, p.y); c.scale(r, r)
  c.lineCap = c.lineJoin = 'round'
  for (let i = 0; i < 2; i++) {
    c.save()
    if (!i) c.translate(0.03,0.08)
    c.beginPath(); c.arc(0, -0.24, 0.4, Math.PI, TAU)
    c.lineTo(0.4, -0.06); c.moveTo(-0.4, -0.24); c.lineTo(-0.4, -0.06)
    c.moveTo(0.64,0.04); c.roundRect(-0.64, -0.08, 1.28, 0.92, 0.14)
    c.moveTo(0,0.28); c.lineTo(0,0.49)
    line(c, i ? '#322d23cf' : '#fffde6b0', i ? 0.18 : 0.26)
    c.restore()
  }
  c.restore()
}
