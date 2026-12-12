import test from 'node:test'
import assert from 'node:assert/strict'
import { ImpactGate } from '../src/sim/impacts'
import { ready, Simulation } from '../src/sim/physics'
import { named, choices } from '../src/sim/boards'
import { readBoard } from '../src/sim/schema'
import { empty, materials, piece } from '../src/sim/model'
import { pitch, SAMPLE_RATE, synthesize } from '../src/sound/voices'

await ready

test('the blank, five starters and voice board are valid, finite and confined', () => {
  for (const key of choices) {
    const board = named(key)
    assert.deepEqual(readBoard(board),board)
    const sim = new Simulation(board)
    sim.advance(480)
    readBoard(sim.board())
    assert.equal(sim.bodies.size, board.pieces.length)
    if (key === 'domino') assert.equal(sim.board().pieces.filter(p => !p.fixed && Math.abs(p.angle+Math.PI/2)>0.48).length,20)
    if (key === 'rain') assert.ok(sim.board().pieces.filter(p => p.shape === 'ball' && p.y > 7.4).length > 10)
    sim.dispose()
  }
})
test('a large steel drop launches the catapult ball and the cradle transmits a swing', () => {
  const cat = new Simulation(named('catapult'))
  cat.advance(200)
  const ball = cat.board().pieces.find(p => p.shape === 'ball')!
  assert.ok(ball.y > 7 && Math.abs(ball.vx) < 0.1)
  cat.apply({kind:'add', piece:piece(cat.next,'ball','steel',2,3.45,1)})
  cat.advance(120)
  assert.ok(cat.bodies.get(ball.id)!.pose.y < 5)
  cat.dispose()
  const cradle = new Simulation(named('cradle'))
  cradle.advance(120)
  assert.ok(cradle.board().pieces.at(-1)!.x > 12.5)
  cradle.dispose()
})
test('loaded resting contacts stay silent, a collision triggers only onsets, an actual topple has all four voices', () => {
  const tower = new Simulation(named('tower'))
  const gate = new ImpactGate()
  function tick(sim: Simulation) {
    gate.before(sim); sim.step()
    return gate.after(sim)
  }
  for (let i = 0; i < 600; i++) assert.equal(tick(tower).length,0)
  const ball = tower.bodies.get(31)!
  tower.grab(ball,ball.pose)
  tower.pull!.target = { x:1.9, y:2.8 }
  for (let i = 0; i < 100; i++) tick(tower)
  tower.pull = undefined
  const heard = new Set<string>()
  for (let i = 0; i < 480; i++) {
    const hits = tick(tower)
    assert.ok(hits.length<=8)
    for (const hit of hits) for (const p of hit.pieces) heard.add(p.material)
  }
  assert.deepEqual(heard,new Set(materials))
  tower.dispose()
  gate.reset()
  const b = empty()
  b.pieces.push(piece(1,'block','steel',1,5,1))
  const sim = new Simulation(b)
  const all = []
  for (let i = 0; i < 400; i++) all.push(...tick(sim))
  assert.equal(all.length,1)
  assert.ok(all[0].at.y > 8.95)
  sim.dispose()
})
test('synth signals are finite, bounded and distinct, with a long steel tail and pitch dropping with size', () => {
  const waves = [...materials,'bang','tape'].map(v => synthesize(v as Parameters<typeof synthesize>[0]))
  const energy = (signal: Float32Array) => signal.reduce((n, x) => n+x*x,0)
  for (const w of waves) {
    assert.ok(w.every(v => Number.isFinite(v) && Math.abs(v) < 1))
    assert.ok(energy(w)>0.1)
    assert.equal(Math.abs(w.at(-1)!),0)
  }
  assert.equal(new Set(waves.map(energy)).size,6)
  const tail = waves.map(w => energy(w.slice(SAMPLE_RATE*0.23))/energy(w))
  assert.ok(tail[2] > 0.02 && tail[2] > 20 * Math.max(tail[0],tail[1],tail[3]))
  for (const material of materials) {
    const rates = ([0,1,2] as const).map(i => pitch(piece(1,'ball',material,i,4,4)))
    assert.ok(rates[0]>rates[1] && rates[1]>rates[2])
  }
})
