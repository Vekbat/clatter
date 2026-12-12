import test from 'node:test'
import assert from 'node:assert/strict'
import { Workshop } from '../src/sim/workshop'
import { empty, loose, piece } from '../src/sim/model'
import { named } from '../src/sim/boards'
import { ready } from '../src/sim/physics'
import { hinge } from '../src/sim/actions'

await ready

test('rewind 600 frames between snapshots then reproduce all 300 moving poses and velocities exactly', () => {
  const uninterrupted = new Workshop(loose())
  const rewound = new Workshop(loose())
  uninterrupted.advance(1421)
  rewound.advance(1421)
  const before = uninterrupted.save()
  rewound.history.seek(821)
  assert.equal(rewound.sim.frame, 821)
  assert.equal(rewound.history.behind, 600)
  rewound.advance(600)
  const actual = rewound.save()
  assert.deepEqual(actual.board.pieces.map(p => p.id), before.board.pieces.map(p => p.id))
  for (let i = 0; i < 300; i++) assert.deepEqual(actual.board.pieces[i], before.board.pieces[i])
  assert.deepEqual(actual,before)
  uninterrupted.sim.dispose(); rewound.sim.dispose()
})

test('restoring between a grab and release reproduces the physical tower collapse', () => {
  const game = new Workshop(named('tower'))
  game.advance(55)
  const home = game.save()
  game.edit({kind:'grab',pull:{id:31,anchor:{x:0,y:0},target:{x:6.5,y:5.55}}})
  for (let i = 1; i <= 80; i++) {
    game.edit({kind:'drag', to:{x:6.5-i*0.055,y:5.55-i*0.033}})
    game.advance(1)
  }
  game.edit({kind:'release'})
  game.advance(109)
  const toppling = game.save()
  game.advance(600)
  const end = game.save()
  game.history.seek(54)
  assert.deepEqual(game.save(), home)
  game.history.seek(113)
  assert.equal(game.sim.pull?.id,31)
  game.history.seek(244)
  assert.deepEqual(game.save(), toppling)
  game.advance(600)
  assert.deepEqual(game.save(), end)
  game.sim.dispose()
})

test('history replays additions, joints, freezes and erases and discards future edits on branch', () => {
  const w = new Workshop(empty())
  w.advance(5)
  w.edit({kind:'add', piece:piece(1,'plank','wood',1,4,3)})
  w.advance(3)
  const p = w.sim.bodies.get(1)!.pose
  w.edit({kind:'join',link:hinge(w.sim,p,w.sim.at(p))!})
  w.advance(1)
  w.edit({kind:'freeze', id:1})
  const frozen = w.save()
  w.advance(4)
  w.edit({kind:'erase',id:1})
  w.advance(15)
  w.history.seek(9)
  assert.deepEqual(w.save(),frozen)
  w.history.seek(17)
  assert.equal(w.sim.bodies.size,0)
  w.history.seek(9)
  w.edit({kind:'gravity'})
  assert.equal(w.history.latest,9)
  w.undo()
  assert.deepEqual(w.save(),frozen)
  w.undo()
  assert.equal(w.sim.bodies.get(1)!.part.fixed,false)
  w.undo()
  assert.equal(w.sim.connectors.size,0)
  w.undo()
  assert.equal(w.sim.bodies.size,0)
  w.sim.dispose()
})

test('rolling 20 s window clamps, keeps a non-aligned oldest frame and survives repeated cuts', () => {
  const w = new Workshop(empty())
  w.edit({kind:'add', piece:piece(1,'ball','rubber',1,3,3)})
  w.advance(67)
  const first = w.save()
  w.advance(1200)
  w.history.seek(-123)
  assert.equal(w.sim.frame,67)
  assert.deepEqual(w.save(),first)
  w.history.seek(850)
  w.advance(8)
  w.history.seek(67)
  assert.deepEqual(w.save(),first)
  w.history.seek(99999)
  assert.equal(w.sim.frame,858)
  w.history.seek(68)
  w.edit({kind:'gravity'})
  assert.equal(w.history.earliest,67)
  assert.equal(w.history.latest,68)
  w.undo()
  w.undo()
  assert.equal(w.history.available,0)
  w.sim.dispose()
})

test('command replay preserves exact poses on every frame through reused handles, switches and repeated branches', () => {
  const w = new Workshop(empty())
  const states = []
  for (let i = 0; i <= 1322; i++) {
    if (i % 23 === 1) w.edit({kind:'add',piece:piece(w.sim.next,'block','wood',0,1+(i%14),1)})
    if (i % 47 === 3 && w.sim.bodies.size) w.edit({kind:'erase',id:[...w.sim.bodies.keys()][0]})
    if (i % 73 === 6) w.edit({kind:'bang',at:{x:7,y:8}})
    if (i > 121) states.push(w.sim.board())
    if (i < 1322) w.advance(1)
  }
  for (let i = 1322; i >= 122; i--) {
    w.history.seek(i)
    assert.deepEqual(w.sim.board(),states[i-122])
  }
  w.history.seek(691)
  w.resume()
  w.advance(99)
  w.history.seek(130)
  assert.deepEqual(w.sim.board(),states[8])
  w.load(named('tower'))
  w.advance(31)
  w.undo()
  assert.deepEqual(w.sim.board(),states[8])
  assert.equal(w.history.available,0)
  w.sim.dispose()
})
