import type { Edit } from './actions'
import { HZ, clamp } from './model'
import type { Simulation, Snapshot } from './physics'

export const WINDOW = 20 * HZ
export const INTERVAL = 8 // A seek replays at most seven steps from a snapshot.

// A snapshot describes the start of its frame, before the commands at that
// frame. A seek returns the end of the requested frame, after its commands.
// Timeline time is simulated time, independent of the playback rate.
export class History {
  private snapshots = new Map<number, Snapshot>()
  private commands = new Map<number, Edit[]>()
  private origin = 0
  latest = 0

  constructor(private sim: Simulation) { this.reset() }
  get earliest() { return Math.max(this.origin, this.latest - WINDOW) }
  get behind() { return this.latest - this.sim.frame }
  get available() { return this.latest - this.earliest }
  get bytes() {
    let n = 0
    for (const s of this.snapshots.values()) n += s.bytes.byteLength
    return n
  }
  reset() {
    this.commands.clear()
    this.snapshots.clear()
    this.origin = this.latest = this.sim.frame
    this.snapshots.set(this.origin, this.sim.snapshot())
  }
  record(edit: Edit) {
    const frame = this.sim.frame
    const list = this.commands.get(frame) ?? []
    // Several pointer samples before a single physics step have the same
    // effect as just the last. Preserve ordering with all non-drag edits.
    if (edit.kind === 'drag' && list.at(-1)?.kind === 'drag') list.pop()
    list.push(edit)
    this.commands.set(frame, list)
    this.sim.apply(edit)
  }
  advanced() {
    this.latest = this.sim.frame
    if (this.latest % INTERVAL) return
    this.snapshots.set(this.latest, this.sim.snapshot())
    const floor = Math.floor(this.earliest / INTERVAL) * INTERVAL
    for (const key of this.snapshots.keys()) if (key < floor) this.snapshots.delete(key)
    for (const key of this.commands.keys()) if (key < floor) this.commands.delete(key)
  }
  seek(target: number) {
    if (!Number.isFinite(target)) return
    target = clamp(Math.round(target), this.earliest, this.latest)
    if (target === this.sim.frame) return
    let frame = target
    while (frame >= Math.max(0, target - INTERVAL) && !this.snapshots.has(frame)) frame--
    const snapshot = this.snapshots.get(frame)
    if (!snapshot) throw new Error('Missing rewind checkpoint')
    this.sim.restore(snapshot)
    for (;;) {
      const edits = this.commands.get(this.sim.frame)
      if (edits) for (const e of edits) this.sim.apply(e)
      if (this.sim.frame === target) break
      this.sim.step()
    }
  }
  private cut() {
    this.latest = this.sim.frame
    for (const key of this.snapshots.keys()) if (key > this.latest) this.snapshots.delete(key)
    for (const key of this.commands.keys()) if (key > this.latest) this.commands.delete(key)
  }
  branch() {
    if (!this.behind) return
    // Do not expose frames that were already pruned from a rolling tape.
    this.origin = this.earliest
    this.cut()
    // A historic pointer no longer has a real finger holding it.
    if (this.sim.pull) this.record({kind: 'release'})
  }
  rollback() {
    if (this.sim.frame < this.earliest) return this.reset()
    this.origin = this.earliest
    this.cut()
    this.commands.delete(this.latest)
    this.snapshots.set(this.latest, this.sim.snapshot())
  }
}
