import test from 'node:test'
import assert from 'node:assert/strict'
import { named } from '../src/sim/boards'
import { global, materials, shapes, snaphole, distance } from '../src/sim/model'

test('the art fixture shows all 16 toys with pegs and wall mounts on holes', () => {
  const b = named('style')
  for (const material of materials) for (const shape of shapes.slice(0,4)) {
    assert.ok(b.pieces.some(p => p.material === material && p.shape === shape))
  }
  for (const p of b.pieces.filter(p => p.shape === 'peg')) assert.equal(distance(p, snaphole(p)), 0)
  for (const { a, b: end, kind } of b.connectors) {
    if (!a.id) assert.equal(distance(a, snaphole(a)), 0)
    if (!end.id) assert.equal(distance(end, snaphole(end)), 0)
    if (kind === 'pin') assert.equal(distance(a, global(end, b.pieces.find(p => p.id === end.id)!)), 0)
  }
})
