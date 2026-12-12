import assert from 'node:assert/strict'
import { named, starters } from '../src/sim/boards'
import { ImpactGate } from '../src/sim/impacts'
import { HZ, contain, empty, materials, piece, seeded, shapes } from '../src/sim/model'
import type { Size } from '../src/sim/model'
import { ready, Simulation } from '../src/sim/physics'
import { readFile } from '../src/sim/schema'
import { Workshop } from '../src/sim/workshop'

await ready
// A busy first few seconds must eventually give way to silence.
for (const name of starters) {
  const sim = new Simulation(named(name))
  const gate = new ImpactGate()
  if (name === 'tower') {
    sim.advance(10 * HZ)
    sim.apply({kind:'bang', at:{x:10.5,y:5.5}})
  }
  let hits = 0, late = 0
  for (let i = 0; i < 60 * HZ; i++) {
    gate.before(sim)
    sim.step()
    const count = gate.after(sim).length
    hits += count
    if (i >= 50 * HZ) late += count
    readFile(sim.board())
  }
  console.log(name, 'contact onsets in 60 s', hits, 'last 10 s', late)
  assert.equal(late, 0)
  sim.dispose()
}

// Random shapes against a wall, repeated drops in a single spot and an
// intentionally overlapping paused layout. Exercise dense contacts and CCD.
const random = seeded(45807)
for (const kind of ['busy','repeat','paused']) {
  const game = new Workshop(empty())
  const total = kind === 'paused' ? 12 : 130
  function tick() {
    game.advance(1)
    readFile(game.sim.board())
  }
  for (let i=0; i<total; i++) {
    const shape = shapes[Math.floor(random()*4)]
    const material = materials[Math.floor(random()*4)]
    const size = Math.floor(random()*3) as Size
    const part = piece(game.sim.next, shape, material, size,
      kind === 'busy' ? random()*16 : 2, kind === 'busy' ? random()*9 : 1, random()*Math.PI)
    Object.assign(part,contain(part,part,part.angle))
    game.edit({kind:'add',piece:part})
    if (kind === 'busy' && i%4===1) game.edit({kind:'bang',at:part})
    if (kind === 'busy' && i%33===1) game.edit({kind:'gravity'})
    if (kind !== 'paused') for (let j=0; j<10; j++) tick()
  }
  for (let i=0; i<240; i++) tick()
  const live = game.save()
  assert.equal(live.board.pieces.length,total)
  game.history.seek(game.sim.frame - 151)
  game.advance(151)
  assert.deepEqual(game.save(),live)
  console.log(kind, total, 'pieces', game.sim.frame, 'saveable frames and 151-frame replay OK')
  game.sim.dispose()
}
