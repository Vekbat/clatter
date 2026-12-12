import { History } from './history'
import { Simulation } from './physics'
import type { Snapshot } from './physics'
import type { Board } from './model'
import type { Edit } from './actions'
import { MAX_LINKS, MAX_PIECES } from './schema'
import type { Saved } from './schema'

type Undo = Omit<Saved, 'board'> & { snapshot: Snapshot; switched: boolean }

export class Workshop {
  readonly sim: Simulation
  readonly history: History
  private edits: Undo[] = []
  private grabStart?: Snapshot
  private pendingStart: boolean
  paused = false
  slow = false
  start: Board
  changed?: () => void
  edited?: (e: Edit) => void
  before?: () => void
  after?: () => void

  constructor(board: Board, restore?: Saved) {
    this.sim = new Simulation(restore?.board ?? board)
    this.history = new History(this.sim)
    this.start = restore?.start ?? board
    this.pendingStart = restore?.pendingStart ?? false
    this.paused = restore?.paused ?? false
    this.slow = restore?.slow ?? false
  }
  save(): Saved {
    return { board: this.sim.board(), paused: this.paused, slow: this.slow,
      start: this.start, pendingStart: this.pendingStart && !this.history.behind }
  }
  get canUndo() { return this.edits.length !== 0 }

  private remember(switched = false) {
    this.edits.push({ snapshot: this.sim.snapshot(), start: this.start, pendingStart: this.pendingStart,
      paused: this.paused, slow: this.slow, switched })
    if (this.edits.length > 40) this.edits.shift()
  }
  // Only drop edits in the abandoned future of this board. Older board
  // switches remain undoable even when the new board starts at frame zero.
  // Forget edits made after the current frame. Each one remembers the Reset
  // point from before it, so the earliest one dropped puts that point back.
  private forget() {
    while (this.edits.length) {
      const last = this.edits.at(-1)!
      if (last.switched || last.snapshot.frame <= this.sim.frame) break
      this.start = last.start
      this.edits.pop()
    }
  }
  private branch() {
    if (!this.history.behind) return
    this.forget()
    // Unplayed edits can only be at the tip of the discarded future.
    this.pendingStart = false
    this.grabStart = undefined
    this.history.branch()
  }
  // Play and Step both pass here before time moves. Other commands can
  // branch the tape without starting a run.
  private preparePlayback() {
    this.branch()
    if (this.pendingStart) {
      this.start = this.sim.board()
      this.pendingStart = false
    }
  }
  resume() {
    this.preparePlayback()
    this.paused = false
  }
  load(board: Board, paused = false, slow = false) {
    this.branch()
    this.remember(true)
    this.grabStart = undefined
    const next = new Simulation(board)
    this.sim.restore(next.snapshot())
    next.dispose()
    this.history.reset()
    this.start = board
    this.pendingStart = false
    this.paused = paused
    this.slow = slow
    this.changed?.()
  }
  edit(edit: Edit) {
    if (edit.kind === 'add' && this.sim.bodies.size >= MAX_PIECES) return false
    if (edit.kind === 'join' && this.sim.connectors.size >= MAX_LINKS) return false
    this.branch()
    switch (edit.kind) {
      case 'grab': this.grabStart = this.sim.snapshot(); break
      case 'release': this.grabStart = undefined; break
      case 'drag': case 'bang': break
      default:
        this.remember()
        if (this.paused) this.pendingStart = true
    }
    this.history.record(edit)
    this.edited?.(edit)
    if (edit.kind !== 'drag') this.changed?.()
    return true
  }
  cancelGrab() {
    if (!this.grabStart) return
    this.sim.restore(this.grabStart)
    this.grabStart = undefined
    this.forget()
    this.history.rollback()
    this.changed?.()
  }
  undo() {
    this.branch()
    const prev = this.edits.pop()
    if (!prev) return this.changed?.()
    this.grabStart = undefined
    this.sim.restore(prev.snapshot)
    this.sim.pull = undefined
    this.start = prev.start
    this.pendingStart = prev.pendingStart
    if (prev.switched) {
      this.history.reset()
      this.paused = prev.paused
      this.slow = prev.slow
    } else this.history.rollback()
    // Undo during playback can return to the middle of a paused build.
    // The remaining pieces are now setting off without another Play click.
    if (!this.paused && this.pendingStart) this.preparePlayback()
    this.changed?.()
  }
  advance(n: number) {
    if (n > 0) this.preparePlayback()
    for (let i = 0; i < n; i++) {
      this.before?.()
      this.sim.step()
      this.after?.()
      this.history.advanced()
    }
  }
}
