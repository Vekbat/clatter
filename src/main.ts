import './style.css'
import { DT } from './sim/model'
import { ready } from './sim/physics'
import { Workshop } from './sim/workshop'
import { choices, named } from './sim/boards'
import { readSave } from './sim/schema'
import type { Saved } from './sim/schema'
import { ImpactGate } from './sim/impacts'
import { AudioRack } from './sound/audio'
import { Scene } from './view/scene'
import { Tape } from './view/tape'
import { Input } from './view/input'
import { $, button, tray } from './view/tray'
import type { Tool } from './view/tray'
import { icon } from './view/icons'
import { menu } from './view/menu'
import { files } from './view/files'

await Promise.all([ready, document.fonts.load('800 15px Nunito')])
tray()
const params = new URLSearchParams(location.search)
const name = params.get('board')
const manual = params.has('frames')
const style = name === 'style'
const saveKey = 'clatter.workbench.v1'
const scene = new Scene()
const tape = new Tape()
const audio = new AudioRack()
const contacts = new ImpactGate()
const muteKey = 'clatter.muted'
try { audio.muted = localStorage.getItem(muteKey) === '1' } catch { /* Storage is optional. */ }
function audioButton() {
  const b = button('mute')
  b.innerHTML = icon(audio.muted ? 'silent' : 'sound')
  b.title = audio.muted ? 'Unmute' : 'Mute'
  b.setAttribute('aria-label', b.title)
}
button('mute').onclick = () => {
  audio.mute(!audio.muted)
  audioButton()
  try { localStorage.setItem(muteKey, audio.muted ? '1' : '0') } catch { /* Session only. */ }
}
audioButton()
for (const gesture of ['pointerdown', 'keydown', 'touchend']) {
  document.addEventListener(gesture, () => { try { audio.unlock() } catch { tip('Sound is unavailable in this browser.') } }, true)
}
let toastTimer: number, storageError = false
function tip(text: string) {
  clearTimeout(toastTimer)
  $('#toast').innerText = text
  toastTimer = window.setTimeout(() => { $('#toast').innerText = '' }, 2600)
}

let saved: Saved | undefined
if (!name) {
  try {
    const raw = localStorage.getItem(saveKey)
    if (raw) saved = readSave(JSON.parse(raw))
  } catch { tip('Couldn’t read the saved board.') }
}
const game = new Workshop(named(name || 'catapult'), saved)
if (name === 'sound-check' && !manual) game.paused = true
const sim = game.sim
const history = game.history
const touch = matchMedia('(pointer:coarse)')
let scrubbing = false, startFrame = 0, interacted = !!saved
const seekTimes: number[] = []
if (style) {
  game.paused = true
  const sample = [...sim.bodies.values()].find(b => b.part.shape === 'block' && b.part.size === 0)!
  sim.grab(sample, sample.pose)
}
const input = new Input(game, scene, refresh, tip)
const instructions: Partial<Record<Tool, string>> = {
  hand: 'Drag a piece onto the board, or grab one to throw it.',
  peg: 'Pegs snap to holes. Use the eraser to take one out.',
  pin: 'Pick a piece to hinge it to a hole, or pin two where they overlap.',
  rope: 'Drag between two pieces or holes, or tap each end.',
  spring: 'Drag between two pieces or holes, or tap each end.',
  freeze: 'Pick a piece to lock it in place. Pick it again to release it.',
  eraser: 'Pick a piece or connector to remove it.',
  bang: 'Tap the board to push nearby pieces outwards.',
}
const pause = button('pause')
let acc = 0, last = performance.now(), lastSave = last
function save() {
  if (name || scrubbing) return // Named fixtures never overwrite the personal board.
  try {
    localStorage.setItem(saveKey, JSON.stringify(game.save()))
    lastSave = performance.now()
  } catch {
    if (!storageError) tip('Autosave unavailable. Export a file to keep this board.')
    storageError = true
  }
}
const boardHints: Record<string, string> = {
  'Tower & wrecking ball': 'Pull the steel ball up to the left and let go.',
  'Domino line': 'Pull back the tape to catch the first domino.',
  'Peg rain': 'Drop more balls between the pegs.',
  'Catapult': 'Drag a piece from the tray, or drop the steel ball on the lever’s left end.',
  'Cradle': 'Pull an end ball to the side and release it.',
  'Sound check': 'Each material plays from small to large. Reset replays your layout.',
}
function hint() {
  if (scrubbing) return game.paused ? 'Previewing the past. Press play to keep this moment.'
    : touch.matches ? 'Release to play from here and cut the striped part.'
    : 'Release cuts the striped part. Esc cancels.'
  if (history.behind) return 'Play or edit to continue from here. Drag right to return.'
  if (input.dragging) return input.dragging === 'peg' ? 'Release over a hole to place the peg.'
    : `Release to drop the ${input.material} ${input.dragging}.`
  if (input.joining) return touch.matches ? 'Pick the other end. Tap Hand to cancel.' : 'Pick the other end. Esc cancels.'
  if (sim.pull && !style) return 'Let go to drop it, or flick to throw.'
  if (input.tool === 'hand' && game.paused && !style) return 'Paused. Arrange pieces, then play. Reset returns here.'
  if (input.tool === 'hand' && interacted && sim.name !== 'Sound check') return 'Try another material, or pull the tape back to try again.'
  if (input.tool === 'hand' && Object.hasOwn(boardHints, sim.name)) return boardHints[sim.name]
  return instructions[input.tool] || (touch.matches ? 'Tap to place. Tap Hand to finish.' : 'Tap to place. Rotate in 15° steps. Esc returns to Hand.')
}
function controls() {
  $('#board-name').innerText = sim.name
  const action = scrubbing ? 'Rewind' : game.paused ? 'Play' : 'Pause'
  pause.disabled = button('step').disabled = button('slow').disabled = scrubbing
  button('gravity').disabled = button('reset').disabled = button('file').disabled = button('boards').disabled = scrubbing
  pause.innerHTML = icon(action.toLowerCase())
  pause.setAttribute('aria-label', action)
  pause.title = action + ' (Space)'
  pause.dataset.scrubbing = String(scrubbing)
  button('gravity').setAttribute('aria-pressed', String(sim.gravity))
  button('undo').disabled = scrubbing || !game.canUndo
  button('slow').textContent = game.slow ? '¼×' : '1×'
  button('slow').setAttribute('aria-pressed', String(game.slow))
}
function draw(alpha = 1) {
  input.updateGuide()
  scene.draw(sim, alpha)
  tape.draw(style ? 1200 : history.available, history.behind, scrubbing, game.paused)
}
function refresh() {
  const text = hint()
  if ($('#hint').textContent !== text) $('#hint').textContent = text
  if (manual || game.paused) draw()
}
function changed() {
  controls(); refresh(); save()
}
game.changed = changed
game.edited = edit => {
  if (edit.kind !== 'gravity') interacted = true
  if (edit.kind === 'bang') {
    scene.effects.ring(edit.at)
    audio.bang(edit.at.x)
  }
}
function clean() { scene.effects.clear(); contacts.reset(); audio.silence() }
game.before = () => contacts.before(sim)
game.after = () => {
  scene.effects.tick()
  for (const hit of contacts.after(sim)) {
    scene.effects.impact(hit, sim.frame)
    audio.impact(hit)
  }
  if (sim.name === 'Sound check' && sim.frame >= 18 && (sim.frame - 18) % 65 === 0) {
    const n = (sim.frame - 18) / 65
    const b = sim.bodies.get(n + 1)
    if (n < 12 && b) {
      scene.effects.ring(b.pose, 'note')
      audio.strike(b.part, b.pose.x, 0.81)
    }
  }
}
function toggle() {
  if (scrubbing) return
  input.abort()
  if (game.paused) game.resume()
  else game.paused = true
  last = performance.now(); acc = 0
  changed()
}
function undo() { if (!scrubbing) { input.abort(); clean(); game.undo(); draw() } }
function seek(frame: number) {
  const started = performance.now()
  scene.effects.clear(); contacts.reset()
  history.seek(frame)
  if (scrubbing) audio.ratchet(sim.frame)
  draw()
  seekTimes.push(performance.now() - started)
  if (seekTimes.length > 500) seekTimes.shift()
}
function singleStep() {
  if (scrubbing) return
  input.abort()
  game.paused = true
  acc = 0
  game.advance(1)
  changed()
}
tape.bind({
  begin() {
    if (input.busy || !history.available || style) return false
    input.abort()
    scrubbing = input.disabled = true
    startFrame = sim.frame
    audio.rewind(true, sim.frame)
    seekTimes.length = 0
    controls()
    $('#hint').textContent = hint()
    return true
  },
  seek(behind) { seek(history.latest - behind) },
  finish(cancel) {
    if (cancel) seek(startFrame)
    scrubbing = input.disabled = false
    audio.rewind(false)
    if (!game.paused && !cancel) game.resume()
    last = performance.now(); acc = 0
    changed(); draw()
  },
  nudge(frames) {
    if (scrubbing || input.busy || !history.available) return
    input.abort()
    game.paused = true
    audio.rewind(true, sim.frame)
    seek(sim.frame + frames)
    audio.rewind(false)
    changed()
  },
})
function load(key?: string) {
  if (scrubbing) return
  input.choose('hand')
  clean()
  if (key) interacted = false
  game.load(key ? named(key) : game.start)
  acc = 0; last = performance.now()
  draw()
}
files(() => ({ ...sim.board(), paused: game.paused, slow: game.slow }), ({paused, slow, ...board}) => {
  if (scrubbing) { tip('Release the tape before importing.'); return }
  input.choose('hand')
  clean()
  interacted = true
  game.load(board, paused, slow)
  acc = 0; last = performance.now()
  draw()
  tip('Board imported. Undo brings the previous board back.')
}, tip)
pause.onclick = toggle
button('step').onclick = singleStep
button('slow').onclick = () => { game.slow = !game.slow; changed() }
const undoButton = button('undo')
undoButton.onclick = undo
// After a tape drag Chromium can deliver a full tap without a click.
// Handle a single finger's release and cancel its compatibility click so
// one tap never consumes two edits. Mouse and keyboard keep native clicks.
let undoTouch: Touch | undefined
undoButton.addEventListener('touchstart', e => {
  undoTouch = !undoButton.disabled && e.touches.length === 1 ? e.touches[0] : undefined
})
undoButton.addEventListener('touchmove', e => {
  const finger = e.touches[0]
  if (undoTouch && (e.touches.length !== 1 ||
    Math.hypot(finger.clientX - undoTouch.clientX, finger.clientY - undoTouch.clientY) > 10)) undoTouch = undefined
})
undoButton.addEventListener('touchcancel', () => { undoTouch = undefined })
undoButton.addEventListener('touchend', e => {
  const start = undoTouch, end = e.changedTouches[0]
  undoTouch = undefined
  if (!e.cancelable || !start || start.identifier !== end.identifier || e.touches.length) return
  e.preventDefault()
  if (undoButton.contains(document.elementFromPoint(end.clientX, end.clientY))) undoButton.click()
}, { passive: false })
button('gravity').onclick = () => { input.abort(); game.edit({ kind: 'gravity' }) }
button('reset').onclick = () => load()
menu('boards', 'board-menu', () => choices.map(key => ({
  text: named(key).name, active: sim.name === named(key).name, action: () => load(key),
})))
document.addEventListener('keydown', e => {
  if (scrubbing) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (!e.repeat) undo()
  } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
    if (e.code === 'Space') {
      // A focused Undo button owns Space, just as it owns Enter.
      if (e.target === undoButton) return
      e.preventDefault()
      if (!e.repeat) toggle()
    } else if (e.key === 'Escape') {
      if (input.busy && sim.pull) clean()
      input.abort(true); input.choose('hand')
    } else if (e.key.toLowerCase() === 'r') input.rotate(e.shiftKey ? -1 : 1)
  }
})
function advance(n: number) { game.advance(Math.max(0, Math.min(36000, Math.floor(n)))); draw() }
function resize() { scene.resize(); draw() }
function tick(now: number) {
  if (!manual && !game.paused && !scrubbing) {
    acc += Math.max(0, Math.min((now - last) / 1000, 0.1)) * (game.slow ? 0.25 : 1)
    while (acc >= DT) { game.advance(1); acc -= DT }
    draw(acc / DT)
    if (now - lastSave > 2000) save()
  } else if (!manual && !scrubbing && scene.effects.moving) {
    scene.effects.tick()
    draw()
  }
  last = now
  requestAnimationFrame(tick)
}
window.addEventListener('pagehide', save)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { input.abort(); audio.silence(); save() }
  last = performance.now(); acc = 0
})
controls()
resize()
refresh()
new ResizeObserver(resize).observe(scene.canvas)
advance(Number(params.get('frames') || 0))
Object.assign(window, { clatter: {
  advance, load, seek, seekTimes: () => seekTimes.slice(), board: () => sim.board(), save: () => game.save(),
  stats: () => ({ frame: sim.frame, count: sim.bodies.size, links: sim.connectors.size,
    paused: game.paused, slow: game.slow, gravity: sim.gravity, tool: input.tool,
    audio: audio.stats, effects: scene.effects.stats,
    held: sim.pull?.id, ready: true, scrubbing, earliest: history.earliest,
    latest: history.latest, behind: history.behind, bytes: history.bytes }),
} })
requestAnimationFrame(tick)
