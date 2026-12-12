import { empty, loose, piece, materials } from './model'
import type { End, Link, Material, Shape, Size } from './model'

class Builder {
  data
  n = 1
  constructor(name: string) { this.data = empty(name) }
  add(shape: Shape, material: Material, size: Size, x: number, y: number, angle = 0) {
    const p = piece(this.n++, shape, material, size, x, y, angle)
    this.data.pieces.push(p)
    return p
  }
  peg(x: number, y: number) { return this.add('peg', 'wood', 1, x, y) }
  link(kind: Link, a: End, b: End, length = 0) {
    this.data.connectors.push({ id: this.n++, kind, a, b, length })
  }
}
const end = (id: number, x = 0, y = 0): End => ({id, x, y})
const hole = (x: number, y: number) => end(0, x, y)

// Posed art board for review. Not a selectable starter.
function style() {
  const b = new Builder('Workbench')
  const left = b.add('plank', 'wood', 2, 2.5, 3.5, 0.27)
  b.link('pin', hole(2.5, 3.5), end(left.id))
  b.add('ball', 'rubber', 2, 1.70, 2.37)
  b.add('ball', 'ice', 1, 2.85, 2.86)
  b.peg(1.5, 4); b.peg(4, 4.5)
  const ball = b.add('ball', 'steel', 2, 5.4, 3.08)
  b.link('rope', hole(6.5, 1), end(ball.id), 2.35)
  const block = b.add('block', 'wood', 2, 8.72, 3.48, -0.13)
  b.link('spring', hole(8.5, 1), end(block.id, 0, -0.32), 2.2)
  b.add('block', 'ice', 2, 11.27, 2.90, -0.22)
  const shelf = b.add('plank', 'steel', 2, 12.5, 3.5, -0.22)
  b.link('rope', hole(11, 1), hole(14.5, 1), 3.73)
  b.link('pin', hole(12.5, 3.5), end(shelf.id))
  b.add('wedge', 'rubber', 1, 13.29, 2.61, -0.22)
  b.peg(14, 4)
  b.peg(4.5, 5.5); b.peg(6, 5.5); b.peg(7.5, 5.5)
  b.peg(5, 6.5); b.peg(6.5, 6.5); b.peg(8, 6.5)
  b.add('block', 'rubber', 0, 4.03, 5.56, 0.45)
  b.peg(10.5, 5); b.peg(12, 5)
  b.peg(9.5, 6); b.peg(11, 6); b.peg(12.5, 6)
  b.add('ball', 'ice', 1, 11.59, 5.60)
  b.add('ball', 'wood', 1, 6.74, 5.87)
  b.add('ball', 'rubber', 0, 7.26, 6.43)
  b.add('wedge', 'steel', 2, 1.63, 8.36)
  b.add('block', 'rubber', 1, 3.32, 8.59)
  b.add('plank', 'ice', 1, 5.6, 8.85)
  b.add('block', 'steel', 1, 5.13, 8.29)
  b.add('wedge', 'ice', 1, 7.86, 8.53)
  b.add('wedge', 'wood', 2, 11.35, 8.36)
  b.add('ball', 'wood', 2, 9.45, 8.35)
  b.add('plank', 'rubber', 2, 13.74, 7.55, -0.40)
  b.add('ball', 'steel', 1, 14.25, 6.61)
  b.peg(13.5, 8.5); b.peg(15, 7.5)
  return b.data
}

function tower() {
  const b = new Builder('Tower & wrecking ball')
  const rows = [
    ['steel', 'steel'], ['ice', 'wood'], ['wood', 'rubber'],
    ['ice', 'wood'], ['wood', 'rubber'], ['ice', 'wood'],
  ] as const
  let floor = 9
  for (const [row, pair] of rows.entries()) {
    for (const x of [9.64, 11.36]) {
      b.add('block', pair[0], 0, x, floor - 0.23)
      b.add('block', pair[1], 0, x, floor - 0.69)
    }
    b.add('plank', row === 2 ? 'ice' : 'wood', 2, 10.5, floor - 1.12)
    floor -= 1.32
  }
  const ball = b.add('ball', 'steel', 2, 6.5, 5.55)
  b.link('rope', hole(6.5, 1), end(ball.id), 4.55)
  return b.data
}

function domino() {
  const b = new Builder('Domino line')
  const colors = ['rubber','wood','wood','steel','wood'] as const
  for (let row = 0; row < 4; row++) {
    const x = 2.72 + 3.52 * row, y = 5.40 + 0.9 * row
    const shelf = b.add('plank', row % 2 ? 'wood' : 'steel', 2, x, y + 0.2)
    shelf.fixed = true
    for (let i = 0; i < 5; i++) {
      const first = !row && !i
      b.add('plank', colors[i], 1, x + (i-2) * 0.704, y - 1.2, -Math.PI/2 + (first ? 0.35 : 0))
    }
  }
  return b.data
}

function rain() {
  const b = new Builder('Peg rain')
  for (let row = 0; row < 5; row++) {
    const left = row % 2 ? 2 : 1
    for (let x = left; x <= 16-left; x += 2) b.peg(x, 3 + row)
  }
  for (const [x, angle] of [[2.5, 0.24], [13.5, -0.24]]) {
    const p = b.add('plank','wood',1,x,2.5,angle)
    b.link('pin',hole(x,2.5),end(p.id))
  }
  for (const x of [3,6.5,9.5,13]) b.peg(x,8.5)
  for (let i = 0; i < 18; i++) {
    const x = 1.12 + i * 0.81, y = 0.59 + ((i * 5) % 7) * 0.155
    const p = b.add('ball',materials[(i*3+1)%4],i % 3 === 1 ? 1 : 0,x,y)
    p.vx = (i%2 ? -1 : 1) * (0.24 + i % 4 * 0.21)
  }
  return b.data
}

function catapult() {
  const b = new Builder('Catapult')
  const lever = b.add('plank','wood',2,5.07,7.66,0.28)
  b.link('pin',hole(4.5,7.5),end(lever.id,-0.592,0))
  b.peg(6.5,8.5)
  b.peg(7,7.5)
  b.add('ball','rubber',1,6.37,7.30)
  b.add('wedge','steel',2,1.06,8.36)
  b.peg(1.5,3); b.peg(2.5,3)
  b.add('ball','steel',2,2,2.356)
  for (const x of [10.5, 14]) {
    const y = x === 14 ? 4 : 6.5
    const shelf = b.add('plank','wood',1,x,y,0)
    b.link('pin',hole(x,y),end(shelf.id))
    b.peg(x - 1,y+0.5); b.peg(x + 1,y+0.5)
    b.add('block',x === 14 ? 'wood' : 'ice',1,x - 0.46,y - 0.56)
    b.add('block',x === 14 ? 'ice' : 'wood',1,x + 0.46,y - 0.56)
    b.add(x === 14 ? 'wedge' : 'block','rubber',0,x,y - (x === 14 ? 1.245 : 1.2))
  }
  const bob = b.add('block','ice',1,10,2.85)
  b.link('spring',hole(10,0.5),end(bob.id,0,-0.19),1.98)
  return b.data
}

function cradle() {
  const b = new Builder('Cradle')
  for (const x of [6.25, 9.75]) {
    const beam = b.add('plank','wood',2,x,1.5)
    for (const off of [-0.75,0.75]) b.link('pin',hole(x+off,1.5),end(beam.id,off))
  }
  for (let i = 0; i < 5; i++) {
    const x = 5 + i * 1.5
    const ball = b.add('ball','rubber',2,i ? x : 1.8,i ? 6 : 1.5 + Math.sqrt(4.5**2 - 3.2**2))
    b.link('rope',hole(x,1.5),end(ball.id),4.5)
  }
  return b.data
}

function soundCheck() {
  const b = new Builder('Sound check')
  b.data.gravity = false
  for (const [i, material] of materials.entries()) {
    for (const size of [0,1,2] as const) b.add('ball',material,size,3.5 + i*3,2.25 + size*2.25)
  }
  return b.data
}

export const starters = ['domino','tower','rain','catapult','cradle'] as const
export const choices = ['blank', ...starters, 'sound-check']
const boards: Record<string, () => ReturnType<typeof empty>> = {
  blank: empty, domino, tower, rain, catapult, cradle, 'sound-check': soundCheck,
  style, loose, pile: () => loose(true),
}
export function named(key: string) {
  return Object.hasOwn(boards,key) ? boards[key]() : empty()
}
