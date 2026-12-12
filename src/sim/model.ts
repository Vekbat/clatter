export const WIDTH = 16
export const HEIGHT = 9
export const HZ = 60
export const DT = 1 / HZ
export const materials = ['wood', 'rubber', 'steel', 'ice'] as const
export const shapes = ['ball', 'block', 'plank', 'wedge', 'peg'] as const
export const links = ['pin', 'rope', 'spring'] as const
export type Material = typeof materials[number]
export type Shape = typeof shapes[number]
export type Size = 0 | 1 | 2
export type Link = typeof links[number]
export type Point = { x: number; y: number }
export type Pose = Point & { angle: number }
export type Design = { shape: Shape; material: Material; size: Size }
export type Part = Design & { id: number; fixed: boolean }
export type Piece = Part & Pose & { vx: number; vy: number; spin: number }
export type End = Point & { id: number } // 0 is the wall, otherwise body-local
export type Connector = { id: number; kind: Link; a: End; b: End; length: number }
export type Board = {
  version: 1
  name: string
  gravity: boolean
  pieces: Piece[]
  connectors: Connector[]
}
export const empty = (name = 'Blank board'): Board =>
  ({ version: 1, name, gravity: true, pieces: [], connectors: [] })

export const properties = {
  wood:   { density: 1, friction: 0.65, bounce: 0.26 },
  rubber: { density: 1.2, friction: 1.3, bounce: 0.81 },
  steel:  { density: 4.8, friction: 0.48, bounce: 0.055 },
  ice:    { density: 0.68, friction: 0.025, bounce: 0.16 },
}

const sizes: Record<Shape, [number, number][]> = {
  ball:  [[0.46, 0.46], [0.86, 0.86], [1.3, 1.3]],
  block: [[0.46, 0.46], [0.82, 0.82], [1.22, 1.22]],
  plank: [[1.44, 0.22], [2.4, 0.30], [3.52, 0.4]],
  wedge: [[0.92, 0.55], [1.54, 0.94], [2.12, 1.28]],
  peg:   [[0.33, 0.33], [0.33, 0.33], [0.33, 0.33]],
}
export function dimensions(d: Design) {
  const [w, h] = sizes[d.shape][d.size]
  return { w, h }
}
export function piece(id: number, shape: Shape, material: Material, size: Size,
                      x: number, y: number, angle = 0): Piece {
  return { id, shape, material, size, x, y, angle, fixed: shape === 'peg', vx: 0, vy: 0, spin: 0 }
}
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function rotate(p: Point, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}
export function local(p: Point, pose: Pose) {
  return rotate({ x: p.x - pose.x, y: p.y - pose.y }, -pose.angle)
}
export function global(p: Point, pose: Pose) {
  const v = rotate(p, pose.angle)
  return { x: pose.x + v.x, y: pose.y + v.y }
}
export function snaphole(p: Point) {
  return { x: clamp(Math.round(p.x * 2) / 2, 0.5, WIDTH - 0.5),
           y: clamp(Math.round(p.y * 2) / 2, 0.5, HEIGHT - 0.5) }
}
export function contain(p: Point, d: Design, angle: number) {
  if (d.shape === 'peg') return snaphole(p)
  const { w, h } = dimensions(d)
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  const rx = d.shape === 'ball' ? w / 2 : (c * w + s * h) / 2
  const ry = d.shape === 'ball' ? h / 2 : (s * w + c * h) / 2
  return { x: clamp(p.x, rx, WIDTH - rx), y: clamp(p.y, ry, HEIGHT - ry) }
}
export function seeded(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

// A reproducible stress fixture. No stacking, pegs or joints at frame zero.
export function loose(gravity = false) {
  const b = empty('300 loose pieces')
  const rand = seeded(1843)
  b.gravity = gravity
  for (let i = 0; i < 300; i++) {
    const p = piece(i + 1, rand() < 0.5 ? 'ball' : 'block', materials[i % 4], 0,
                    0.56 + (i % 25) * 0.62, 0.48 + Math.floor(i / 25) * 0.73)
    p.vx = rand() * 10 - 5
    p.vy = rand() * 10 - 5
    p.spin = rand() * 6 - 3
    b.pieces.push(p)
  }
  return b
}
