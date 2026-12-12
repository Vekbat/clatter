import R from '@dimforge/rapier2d-compat'
import { loose } from '../src/sim/model'
import { ready, Simulation } from '../src/sim/physics'

await ready
function summary(samples: number[]) {
  const sorted = samples.slice().sort((a, b) => a - b)
  const at = (p: number) => +sorted[Math.floor(p * (sorted.length - 1))].toFixed(3)
  return { median: at(0.5), p95: at(0.95), max: at(1) }
}
console.log('Node', process.version, process.platform, process.arch, 'Rapier', R.version())
for (const [name, gravity, warmup] of [['moving', false, 20], ['falling', true, 25], ['pile', true, 700]] as const) {
  const sim = new Simulation(loose(gravity))
  sim.advance(warmup)
  const bytes: number[] = [], save: number[] = [], restore: number[] = [], step: number[] = [], awake: number[] = []
  for (let i = -12; i < 120; i++) {
    const start = performance.now()
    sim.step()
    const a = performance.now()
    const snap = sim.world.takeSnapshot()
    const b = performance.now()
    const copy = R.World.restoreSnapshot(snap)
    const c = performance.now()
    copy.free()
    if (i >= 0) {
      step.push(a - start); bytes.push(snap.byteLength); save.push(b - a); restore.push(c - b)
      awake.push(Array.from(sim.bodies.values()).filter(v => !v.rigid.isSleeping()).length)
    }
  }
  console.log(name, { samples: bytes.length, awake: summary(awake), bytes: summary(bytes),
    saveMs: summary(save), restoreMs: summary(restore), stepMs: summary(step) })
  sim.dispose()
}
