import { pin, rope } from './hardware'
import { swatch } from './paint'
import { materials, shapes } from '../sim/model'
import type { Material, Shape } from '../sim/model'

const strokes: Record<string, string> = {
  boards: '<rect x="2" y="3.5" width="20" height="17" rx="2.8"/>' + [8, 12, 16].flatMap(y =>
    [7, 12, 17].map(x => `<circle cx="${x}" cy="${y}" r="1.12" fill="currentColor" stroke="none"/>`)).join(''),
  down: '<path d="M6 9l6 6 6-6"/>',
  undo: '<path d="m9 5-6 6 6 6M4 11h10c4 0 6 2.5 6 6v1"/>',
  reset: '<path d="M4 5v6h6M4 11a8.4 8.4 0 1 1 1.6 6"/>',
  file: '<path d="M3 6a2 2 0 0 1 2-2h4l2.5 3H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  load: '<path d="M12 15V3m5 5-5-5-5 5M4 16v4h16v-4"/>',
  gravity: '<path d="M12 3v13m-5-5 5 5 5-5M4 20h16"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
  silent: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6"/>',
  rotate: '<path d="m3.5 8 5-5 5 5-5 5zM20 10a8 8 0 0 1-9 10m0 0 3 2m-3-2 3-4"/>',
  play: '<path d="M6 4a1 1 0 0 1 1.5-.8l13 8a1 1 0 0 1 0 1.6l-13 8A1 1 0 0 1 6 20z" fill="currentColor" stroke="none"/>',
  pause: '<g stroke="none" fill="currentColor"><rect x="5" y="3.5" width="5" height="17" rx="1.4"/><rect x="14" y="3.5" width="5" height="17" rx="1.4"/></g>',
  step: '<path d="M4.5 5.5 14 12l-9.5 6.5z" fill="currentColor"/><path d="M18 5v14" stroke-width="3"/>',
  rewind: '<path d="m11.5 6-9 6 9 6zm10 0-9 6 9 6z" fill="currentColor" stroke-width="1.4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
}
export function icon(name: string, size = 21) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[name]}</svg>`
}

const drawings: Record<string, string> = {
  spring: '<g transform="translate(0 2) rotate(-12 17 17)"><path d="M2 15h4'+ Array.from({length: 4}, ()=>'c5-9 9-8 5.5 0s-5.5 9 0 0').join('') +'h5" stroke="#496177" stroke-width="2.5"/></g>',
  hand: '<path d="M10 28 4 18q-1-4 3-3l4 3L9 7q.5-4 4-1l2 8V4q2-4 4 0v10l1-8q2-3 4 0l-1 9 2-5q4-2 4 2l-2 11-4 6zM11 28v3h12v-3"/>',
  freeze: '<path d="M10 15v-4a7 7 0 0 1 14 0v4"/><rect x="6" y="14" width="22" height="16" rx="3"/><path d="M17 21v4"/><circle fill="currentColor" cx="17" cy="21" r="1.25"/>',
  eraser: '<g transform="rotate(38 17 17)"><rect x="9" y="4" width="16" height="26" rx="3"/><path d="M9 18h16M9 22h16"/></g>',
  bang: '<path d="m17 4 3 8 9-3-5 8 7 5-10 1-1 8-6-7-9 4 4-9-6-6 10 1zM4 8q2-4 7-5m13 0q5 2 7 7M4 25l-2-5m28 6-5 4"/>',
}
export function art(name: string) {
  if (drawings[name]) return `<svg aria-hidden="true" viewBox="0 0 34 34" class="art" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" stroke-width="2.4">${drawings[name]}</svg>`
  return `<canvas class="art" data-art="${name}" aria-hidden="true"></canvas>`
}

export function illustrate(material: Material, angle = 0) {
  for (const el of document.querySelectorAll<HTMLCanvasElement>('[data-art]')) {
    const name = el.dataset.art!
    const isPiece = (shapes as readonly string[]).includes(name)
    const isMat = (materials as readonly string[]).includes(name)
    const c = el.getContext('2d')!
    el.width = 192; el.height = 120
    const turn = isPiece && name !== 'peg' ? angle : 0
    const s = Math.abs(Math.sin(turn)), t = Math.abs(Math.cos(turn))
    const zoom = name === 'peg' ? 258 : name === 'plank' ? Math.min(71, 103 / (2.4 * s + 0.30 * t))
      : name === 'wedge' ? Math.min(104, 102 / (1.54 * s + 0.94 * t))
        : isMat ? 111 : name === 'block' ? 110 / Math.max(1, s + t) : 104
    c.setTransform(zoom, 0, 0, zoom, 94, 56)
    if (isPiece || isMat) {
      swatch(c, isMat ? name as Material : name === 'peg' ? 'wood' : material,
             isPiece ? name as Shape : 'block', zoom, turn)
    } else if (name === 'pin') {
      pin(c, { x: 0, y: 0 }, 0.447)
    } else {
      const a = { x: -0.88, y: -0.12 }, b = { x: 0.88, y: -0.12 }
      c.setTransform(87, 0, 0, 87, 92, 58)
      a.y = b.y = -0.31
      c.scale(0.66, 0.66)
      a.x = -1.29; b.x = 1.29
      for (let i = -1; i <= 1; i++) rope(c, { ...a, y: a.y + i * 0.048 }, { ...b, y: b.y + i * 0.048 }, 3.17)
      pin(c, a, 0.20, false); pin(c, b, 0.20, false)
    }
  }
}
