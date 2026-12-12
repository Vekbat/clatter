import type { Impact } from '../sim/impacts'
import type { Part } from '../sim/model'
import { WIDTH, clamp } from '../sim/model'
import { duration, pitch, SAMPLE_RATE, synthesize } from './voices'
import type { Voice } from './voices'

const LIMIT = 12
type Active = {
  source: AudioBufferSourceNode; gain: GainNode; power: number
  time: number; lifetime: number; voice: Voice
}

export class AudioRack {
  private ctx?: AudioContext
  private out?: GainNode
  private buffers = new Map<Voice, AudioBuffer>()
  private active = new Set<Active>()
  private lastTick = -1
  private tooth = 0
  private winding = false
  muted = false
  peak = 0
  counts = { wood: 0, rubber: 0, steel: 0, ice: 0, bang: 0, tape: 0 }
  get stats() {
    return { state: this.ctx?.state || 'locked', muted: this.muted, peak: this.peak, live: this.active.size,
      winding: this.winding, counts: { ...this.counts } }
  }
  unlock() {
    if (this.muted || typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      const c = this.ctx = new AudioContext({ latencyHint: 'interactive' })
      const bus = this.out = c.createGain()
      bus.gain.value = 0.68
      const limit = c.createDynamicsCompressor()
      limit.threshold.value = -11; limit.knee.value = 9; limit.ratio.value = 6
      limit.attack.value = 0.002; limit.release.value = 0.14
      bus.connect(limit).connect(c.destination)
      for (const name of Object.keys(duration) as Voice[]) {
        const samples = synthesize(name)
        const buffer = c.createBuffer(1, samples.length, SAMPLE_RATE)
        buffer.getChannelData(0).set(samples)
        this.buffers.set(name, buffer)
      }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }
  mute(value: boolean) {
    this.muted = value
    if (value) this.silence()
    else this.unlock()
  }
  private stop(sound: Active) {
    const now = this.ctx!.currentTime
    sound.gain.gain.setTargetAtTime(0, now, 0.002)
    sound.source.stop(now + 0.01)
    this.active.delete(sound)
  }
  silence() { for (const s of this.active) this.stop(s) }
  rewind(on: boolean, frame = 0) {
    this.silence()
    this.winding = on
    this.tooth = Math.floor(frame / 6)
  }
  ratchet(frame: number) {
    if (!this.winding || !this.ctx) return
    const tooth = Math.floor(frame / 6)
    if (tooth === this.tooth || this.ctx.currentTime - this.lastTick < 0.036) return
    this.lastTick = this.ctx.currentTime
    this.tooth = tooth
    this.play('tape',0.36,tooth % 2 ? 1.02 : 0.93,0)
  }
  bang(x: number) { this.play('bang',1,1,x / WIDTH * 1.3 - 0.65) }
  strike(p: Part, x: number, power: number) {
    const variation = (p.id % 7 - 3) * 0.009 + 0.04 * power
    this.play(p.material, power, pitch(p) * (1 + variation), x / WIDTH * 1.36 - 0.68)
  }
  impact({ pieces, at, power }: Impact) {
    if (this.winding) return
    this.strike(pieces[0], at.x, power)
    if (pieces[1] && pieces[0].material !== pieces[1].material && power > 0.19)
      this.strike(pieces[1], at.x, power * 0.62)
  }
  private play(voice: Voice, power: number, rate: number, pan: number) {
    const c = this.ctx
    if (!c || this.muted || !this.out || this.winding !== (voice === 'tape') || c.state !== 'running') return
    const time = c.currentTime
    if (this.active.size >= LIMIT) {
      let quiet: Active | undefined, lowest = power
      for (const s of this.active) {
        const remaining = s.power * Math.exp(-5 * (time - s.time) / s.lifetime)
        if (remaining < lowest) { quiet = s; lowest = remaining }
      }
      if (!quiet) return
      this.stop(quiet)
    }
    const source = c.createBufferSource()
    source.buffer = this.buffers.get(voice)!
    source.playbackRate.value = rate
    const gain = c.createGain()
    gain.gain.value = power ** 1.2
    const stereo = c.createStereoPanner()
    stereo.pan.value = clamp(pan, -1, 1)
    source.connect(gain).connect(stereo).connect(this.out)
    const slot = { source, gain, power, time, lifetime: duration[voice] / rate, voice }
    this.active.add(slot)
    this.peak = Math.max(this.peak, this.active.size)
    this.counts[voice]++
    source.onended = () => { this.active.delete(slot); source.disconnect(); gain.disconnect(); stereo.disconnect() }
    source.start()
  }
}
