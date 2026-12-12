import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, loose, piece } from '../src/sim/model'
import { Simulation, ready } from '../src/sim/physics'

await ready

test('300-piece runs finish at identical positions, rotations and velocities', () => {
  function run() {
    const sim = new Simulation(loose(true))
    sim.advance(360)
    const result = sim.board()
    sim.dispose()
    return result
  }
  const a = run(), b = run()
  assert.deepEqual(a, b)
  assert.equal(a.pieces.length, 300)
  for (const p of a.pieces) {
    assert.ok(p.x > 0 && p.x < 16 && p.y > 0 && p.y < 9)
  }
})

test('hand uses a pull, and a released piece keeps moving inside the frame', () => {
  const board = empty()
  board.gravity = false
  board.pieces.push(piece(1, 'ball', 'wood', 1, 3, 4))
  const sim = new Simulation(board)
  const b = sim.at({x: 3, y: 4})[0]
  sim.grab(b, b.pose)
  sim.pull!.target = { x: 11, y: 4 }
  sim.step()
  assert.ok(b.pose.x > 3 && b.pose.x < 4)
  sim.advance(5)
  sim.pull = undefined
  const start = b.pose.x
  sim.advance(10)
  assert.ok(b.pose.x > start + 1)
  sim.advance(80)
  assert.ok(b.pose.x < 15.7 && b.pose.x > 0.3)
  sim.dispose()
})
