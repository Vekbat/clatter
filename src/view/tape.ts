import { HZ, clamp } from '../sim/model'
import { WINDOW } from '../sim/history'
import { $ } from './tray'

export type TapeControl = {
  begin: () => boolean
  seek: (behind: number) => void
  finish: (cancel: boolean) => void
  nudge: (frames: number) => void
}
// Keep marks and hit coordinates in one scale. The small lead-in leaves
// enough room for the first label even on a narrow phone.
function ruler(w: number) {
  const start = Math.min(21, w * 0.085)
  // Small screens need room on the right for the whole tab, not just
  // its centre. Marks, hit testing, gold fill and handle use one scale.
  const end = w < 670 ? w - 9 : w
  return { start, end, span: end - start }
}

export class Tape {
  private tape = $('#tape')
  private canvas = $<HTMLCanvasElement>('#tape canvas')
  private head = $('#head')
  private time = $('#readout')
  private offset = $('#offset')
  private label = $('#label')
  private key = ''
  private indicator = ''
  private pointer?: number

  bind(controller: TapeControl) {
    const tape = this.tape
    const seek = (e: PointerEvent) => {
      const r = tape.getBoundingClientRect()
      const {end,span} = ruler(r.width)
      controller.seek(Math.round((r.left + end - e.clientX) * WINDOW / span))
    }
    const end = (cancel: boolean) => {
      if (this.pointer === undefined) return
      this.pointer = undefined
      controller.finish(cancel)
    }
    tape.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 || this.pointer !== undefined || !controller.begin()) return
      e.preventDefault()
      this.pointer = e.pointerId
      tape.setPointerCapture(e.pointerId)
      seek(e)
    }
    tape.onpointermove = e => { if (e.pointerId === this.pointer) seek(e) }
    tape.onpointerup = e => { if (e.pointerId === this.pointer) { seek(e); end(false) } }
    tape.onpointercancel = tape.onlostpointercapture = () => end(true)
    window.addEventListener('blur', () => end(true))
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.pointer !== undefined) {
        e.stopImmediatePropagation()
        end(true)
      }
    }, true)
    tape.onkeydown = e => {
      const byKey: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: HZ, PageDown: -HZ, Home: -WINDOW, End: WINDOW }
      if (e.key in byKey) {
        e.preventDefault()
        controller.nudge(byKey[e.key] * (e.shiftKey ? 10 : 1))
      }
    }
  }
  draw(available: number, behind: number, scrubbing: boolean, paused: boolean) {
    const canvas = this.canvas, w = canvas.clientWidth, h = canvas.clientHeight
    const scale = Math.max(2, devicePixelRatio)
    const range = WINDOW / HZ
    const {end,span} = ruler(w)
    const cursor = end - span * clamp(behind / WINDOW, 0, 1)
    const indicator = [available, behind, w, scrubbing, paused].join(',')
    if (indicator !== this.indicator) {
      this.indicator = indicator
      const inset = String(end < w)
      if (this.tape.dataset.inset !== inset) this.tape.dataset.inset = inset
      this.head.style.left = cursor + 'px'
      this.offset.hidden = !scrubbing
      const action = paused ? 'Stay paused' : 'Release to play'
      const floating = scrubbing && getComputedStyle(this.offset).display !== 'none'
      const label = floating ? 'Rewind' : scrubbing ? action : 'Pull to rewind'
      if (this.label.textContent !== label) this.label.textContent = label
      const readout = behind ? '−' + (behind / HZ).toFixed(behind < 60 ? 2 : 1) + 's' : 'Now'
      const edge = floating ? 'Now' : readout
      if (this.time.textContent !== edge) this.time.textContent = edge
      if (scrubbing) {
        this.offset.style.left = clamp(cursor, Math.min(w/2,91), Math.max(w/2,w-91)) + 'px'
        const caption = readout + ' · ' + action
        if (this.offset.textContent !== caption) this.offset.textContent = caption
      }
      this.tape.setAttribute('aria-valuemin', String(-available / HZ))
      this.tape.setAttribute('aria-valuenow', String(-behind / HZ))
      this.tape.setAttribute('aria-valuetext', behind ? (behind / HZ).toFixed(2) + ' seconds ago' : 'Now')
    }
    const recorded = Math.round(span * available / WINDOW)
    const key = [w, h, scale, recorded, Math.round(cursor)].join(',')
    if (key === this.key || !w) return
    this.key = key
    const cw = Math.round(w * scale), ch = Math.round(h * scale)
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
    const c = canvas.getContext('2d')!
    c.setTransform(scale, 0, 0, scale, 0, 0)
    const left = recorded >= span - 0.5 ? 0 : end - recorded
    c.fillStyle = '#e5e1d5'; c.fillRect(0, 0, w, h)
    c.fillStyle = '#ffcd55'; c.fillRect(left, 0, w - left, h)
    if (behind) {
      c.save()
      c.beginPath(); c.rect(cursor, 0, w - cursor, h); c.clip()
      c.fillStyle = '#f5e0b0'; c.fillRect(0, 0, w, h)
      c.beginPath()
      for (let x = w + h; x > cursor; x -= 10) { c.moveTo(x,0); c.lineTo(x - h,h) }
      c.strokeStyle = '#c3964e4d'; c.lineWidth = 3; c.stroke()
      c.restore()
    }
    c.textAlign = 'center'
    c.font = '900 ' + (h < 37 ? 11 : 13) + 'px Nunito, sans-serif'
    const minor = w >= 760 ? 10 : w >= 370 ? 5 : 2
    for (let i = 0; i <= range * minor; i++) {
      const sec = i / minor
      const x = Math.round(end - span * sec / range)
      const major = i % minor === 0, big = i % (5 * minor) === 0
      const tick = big ? 0.42 : major ? 0.31 : sec % 0.5 === 0 ? 0.23 : 0.14
      c.fillStyle = x < left ? '#777265' : x > cursor ? '#815c31' : '#523c20'
      const thick = major ? 2 : 1
      c.fillRect(x - thick / 2, 0, thick, Math.round(h * tick))
      if (sec && (big || major && w >= 740)) c.fillText('−' + sec + (big ? 's' : ''), x, h - 6)
    }
  }
}
