import type { Point } from '../sim/model'
import { clamp, HEIGHT, WIDTH, seeded } from '../sim/model'
import type { Impact } from '../sim/impacts'
import type { Pen } from './paint'
import { TAU, circle, line } from './paint'

type Puff = { at: Point; age: number; dx: number; dy: number; r: number; color: string }
const dustColors = {
  wood: ['#fff2cd','#bc864b'], rubber: ['#ffecd4','#d87b60'],
  steel: ['#f2f9ff','#8191a1'], ice: ['#ffffff','#80bcc9'],
}
type Ring = { at: Point; age: number; kind: 'bang' | 'note' }

export class Effects {
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private frame = document.querySelector<HTMLElement>('#frame')!
  private dust: Puff[] = []
  private rings: Ring[] = []
  private shake = 0
  puffs = 0
  shakes = 0
  get moving() { return this.dust.length || this.rings.length || this.shake }
  get stats() {
    return { puffs: this.puffs, shakes: this.shakes, particles: this.dust.length, rings: this.rings.length }
  }
  clear() {
    this.rings.length = this.dust.length = this.shake = 0
    this.frame.style.transform = ''
  }
  impact({at, power, pieces}: Impact, frame: number) {
    if (power < 0.46 || this.dust.length > 110) return
    this.puffs++
    const tone = dustColors[pieces.some(b => b.material === 'ice') ? 'ice' : pieces[0].material]
    const rand = seeded((at.x * 82849 + at.y * 5213 + frame * 7441) | 0)
    for (let i = 0; i < Math.round(5 + power * 6); i++) {
      const angle = rand() * TAU, speed = (0.28 + rand() * 0.8) * power
      let dx = Math.cos(angle) * speed, dy = Math.sin(angle) * speed - 0.15
      if (at.y > HEIGHT - 0.6) dy = -Math.abs(dy) - 0.2
      if (at.y < 0.5) dy = Math.abs(dy)
      if (at.x > WIDTH - 0.5) dx = -Math.abs(dx)
      if (at.x < 0.5) dx = Math.abs(dx)
      this.dust.push({ at, age: 0, dx, dy, color: tone[i % 3 === 1 ? 1 : 0], r: 0.035 + rand() * power * 0.114 })
    }
    if (!this.reduced.matches && power > 0.94 && !this.shake) { this.shake = 5; this.shakes++ }
  }
  ring(at: Point, kind: Ring['kind'] = 'bang') { this.rings.push({ at, kind, age: 0 }) }
  tick() {
    if (this.shake) {
      this.shake--
      const d = this.reduced.matches ? 0 : [0, -0.5, 0.85, -1.4, 1.7][this.shake]
      this.frame.style.transform = d ? `translate(${d * 0.66}px,${d}px)` : ''
    }
    if (this.dust.length) this.dust = this.dust.filter(q => ++q.age < 19)
    if (this.rings.length) this.rings = this.rings.filter(q => ++q.age < (q.kind === 'note' ? 38 : 20))
  }
  draw(c: Pen) {
    if (!this.moving) return
    c.save()
    for (const q of this.dust) {
      const t = q.age / 19, drift = Math.sqrt(t + 0.037) * (this.reduced.matches ? 0.35 : 1)
      c.globalAlpha = (1 - t) ** 1.17 * 0.87
      circle(c, q.at.x + q.dx * drift, q.at.y + q.dy * drift + 0.13 * t * t,
        q.r * (0.83 + t), q.color)
    }
    for (const q of this.rings) {
      const note = q.kind === 'note', t = q.age / (note ? 38 : 20)
      const r = note ? 0.8 + 0.18*t : 0.15 + 1.95 * (this.reduced.matches ? 0.22 : 1 - (1 - t) ** 3)
      c.globalAlpha = clamp(1 - t * t, 0, 1)
      c.beginPath(); c.arc(q.at.x,q.at.y,r,0,TAU)
      line(c, '#fff9df', 0.1 * (1-t) + 0.019)
      line(c, note ? '#17776c' : '#f08835', 0.043 * (1-t) + 0.01)
      if (!note) {
        c.beginPath(); c.arc(q.at.x,q.at.y,r * 0.72,0,TAU)
        line(c, '#ffebaa', 0.05 * (1-t))
      }
    }
    c.restore()
  }
}
