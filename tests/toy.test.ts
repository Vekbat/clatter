import assert from 'node:assert/strict'
import test from 'node:test'
import { anchor, hinge, resolve, tether } from '../src/sim/actions'
import { named } from '../src/sim/boards'
import { distance, empty, global, piece } from '../src/sim/model'
import { Simulation, ready } from '../src/sim/physics'
import { readSave } from '../src/sim/schema'
import { Workshop } from '../src/sim/workshop'

await ready

test('thirty unfixed mixed pieces stand ten seconds, then fall under a swinging ball', () => {
  const board = named('tower')
  const sim = new Simulation(board)
  const stack = board.pieces.slice(0, -1)
  assert.equal(stack.length, 30)
  assert.equal(new Set(stack.map(p => p.material)).size, 4)
  assert.ok(stack.every(p => !p.fixed))
  let travel = 0, drift = 0, rotation = 0
  for (let step = 0; step < 600; step++) {
    sim.step()
    for (const p of stack) {
      const { pose } = sim.bodies.get(p.id)!
      travel = Math.max(travel, distance(p, pose))
      drift = Math.max(drift, Math.abs(p.x - pose.x))
      rotation = Math.max(rotation, Math.abs(pose.angle))
    }
  }
  const asleep = stack.filter(p => sim.bodies.get(p.id)!.rigid.isSleeping()).length
  console.log({ travel, drift, rotation, asleep })
  assert.ok(travel < 0.01 && drift < 0.005 && rotation < 0.01)
  assert.equal(asleep, 30)
  const ball = sim.bodies.get(31)!
  sim.grab(ball, ball.pose)
  sim.pull!.target = { x: 1.9, y: 2.8 }
  sim.advance(100)
  sim.pull = undefined
  sim.advance(300)
  const fallen = stack.filter(p => distance(p, sim.bodies.get(p.id)!.pose) > 0.5).length
  console.log('fallen over 0.5 m', fallen)
  assert.ok(fallen > 15)
  sim.dispose()
})

test('paused save and reload preserve full JSON and reject dangling joints', () => {
  const w = new Workshop(named('tower'))
  w.paused = true
  w.advance(72)
  const save = w.save()
  const copy = new Workshop(empty(), readSave(JSON.parse(JSON.stringify(save))))
  assert.deepEqual(save, copy.save())
  save.board.pieces.pop()
  assert.throws(() => readSave(save), /missing piece/)
  w.sim.dispose(); copy.sim.dispose()
})

test('undo restores a piece, its live hinge, handles after ID reuse and gravity', () => {
  const w = new Workshop(empty())
  const p = piece(1, 'plank', 'steel', 2, 3, 3)
  w.edit({kind: 'add', piece: p})
  const h = hinge(w.sim, {x: 2.13, y: 3.06}, w.sim.at({x: 2.13, y: 3.06}))!
  assert.deepEqual(h.a, {id: 0, x: 2, y: 3})
  w.edit({kind: 'join', link: h})
  w.advance(60)
  const prior = w.save()
  w.edit({kind: 'erase', id: 1})
  assert.equal(w.sim.connectors.size, 0)
  w.edit({kind: 'add', piece: piece(3, 'ball', 'wood', 0, 5, 6)})
  w.edit({kind: 'gravity'})
  assert.equal(w.sim.gravity, false)
  w.undo(); w.undo(); w.undo()
  assert.deepEqual(w.save(), prior)
  w.advance(60)
  assert.ok(distance(resolve(w.sim, h.b), h.a) < 0.01)
  w.edit({kind: 'erase', id: h.id})
  assert.equal(w.sim.bodies.size, 1)
  assert.equal(w.sim.world.impulseJoints.len(), 0)
  w.sim.dispose()
})

test('overlap hinge joins two pieces, not the board', () => {
  const w = new Workshop(empty())
  for (const p of [piece(1,'plank','steel',1,5,3),piece(2,'block','wood',1,5,3)]) w.edit({kind:'add',piece:p})
  const j = hinge(w.sim, {x: 5, y: 3}, w.sim.at({x: 5,y: 3}))!
  assert.deepEqual([j.a.id, j.b.id], [1, 2])
  w.edit({kind:'join',link:j})
  w.advance(36)
  const a = resolve(w.sim,j.a), b = resolve(w.sim,j.b)
  assert.ok(distance(a,b) < 0.01 && a.y > 4)
  w.sim.dispose()
})

test('rope limits length and spring extends and recoils', () => {
  for (const kind of ['rope','spring'] as const) {
    const w = new Workshop(empty())
    const p = piece(1, 'block', 'wood', 1, 8, 3)
    w.edit({kind:'add',piece:p})
    const a = anchor({x: 8, y: 1})
    const j = tether(w.sim, kind, a, anchor(p,w.sim.bodies.get(1)))!
    w.edit({kind:'join',link:j})
    w.edit({kind:'bang',at:{x: 8,y: 2}})
    let max = 0, min = Infinity
    for (let i = 0; i < 120; i++) {
      w.advance(1)
      const d = distance(a, global(j.b, w.sim.bodies.get(1)!.pose))
      max = Math.max(max,d)
      if (i > 30) min = Math.min(min,d)
    }
    console.log(kind, { max, min, rest: j.length })
    if (kind === 'rope') assert.ok(max < j.length + 0.03)
    else assert.ok(max > j.length + 0.3 && min < j.length)
    w.sim.dispose()
  }
})

test('tip grab of a heavy plank settles and limited pulls feel heavier for steel', () => {
  function hold(material: 'wood' | 'steel') {
    const board = empty()
    board.pieces.push(piece(1,'plank',material,2,6,4))
    const sim = new Simulation(board)
    const b = sim.bodies.get(1)!
    sim.grab(b,{x:7.7,y:4})
    sim.pull!.target = {x:9,y:4}
    sim.advance(6)
    const initial = b.pose.x
    sim.advance(494)
    assert.ok(distance(global(sim.pull!.anchor,b.pose),sim.pull!.target) < 0.01)
    assert.ok(Math.abs(b.rigid.angvel()) < 0.01)
    sim.dispose()
    return initial
  }
  assert.ok(hold('wood') > hold('steel') + 0.1)
})

test('CCD keeps a fast thin plank from passing through another', () => {
  const board = empty()
  board.gravity = false
  const fast = piece(1,'plank','steel',0,8,2)
  fast.vy = 111
  const stop = piece(2,'plank','wood',0,8,4.6)
  stop.fixed = true
  board.pieces.push(fast,stop)
  const sim = new Simulation(board)
  sim.advance(3)
  const p = sim.board().pieces[0]
  assert.ok(p.y < 4.6 && p.vy < 0)
  sim.dispose()
})

test('a wedge resting on its diagonal stays saveable on every frame, sleeps and rewinds exactly', () => {
  const board = empty()
  board.pieces.push(piece(1,'wedge','steel',1,3,8.25,2.593))
  const game = new Workshop(board)
  for (let i=0; i<600; i++) {
    game.advance(1)
    const state = game.save()
    const point = state.board.pieces[0]
    assert.ok(point.x >= 0 && point.x <= 16 && point.y >= 0 && point.y <= 9)
    readSave(JSON.parse(JSON.stringify(state)))
  }
  assert.equal(game.sim.bodies.get(1)!.rigid.isSleeping(),true)
  const settled = game.save()
  const reloaded = new Workshop(empty(), readSave(JSON.parse(JSON.stringify(settled))))
  assert.deepEqual(reloaded.save(), settled)
  game.history.seek(23)
  game.advance(577)
  assert.deepEqual(game.save(),settled)
  reloaded.sim.dispose()
  game.sim.dispose()
})
