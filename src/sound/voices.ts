import { seeded } from '../sim/model'
import type { Material, Part } from '../sim/model'

export type Voice = Material | 'bang' | 'tape'
export const SAMPLE_RATE = 32000
export const duration = { wood: 0.34, rubber: 0.26, steel: 1.45, ice: 0.36, bang: 0.61, tape: 0.048 }
export const pitch = (p: Part) => [1.31, 1, 0.735][p.size] *
  (p.shape === 'plank' ? 0.86 : p.shape === 'peg' ? 1.45 : 1)

// Modal resonances (Hz, amplitude, decay time). The near-unison steel modes
// beat slowly. The rubber and bass voices use a falling pitch envelope.
const modes: Record<Voice, number[][]> = {
  wood: [[298,0.78,0.049],[521,0.56,0.032],[873,0.4,0.029],[1650,0.21,0.012]],
  rubber: [[161,0.19,0.025],[380,0.105,0.015]],
  steel: [[498,0.5,0.29],[500.7,0.32,0.23],[882,0.38,0.175],[1510,0.22,0.131],[2556,0.33,0.105],[3773,0.125,0.058]],
  ice: [[1570,0.36,0.058],[2347,0.51,0.043],[3371,0.32,0.026],[5142,0.15,0.029]],
  bang: [[94,0.5,0.065],[131,0.23,0.047]],
  tape: [[945,0.55,0.005],[1887,0.31,0.0024]],
}
const balance = { wood: 0.76, rubber: 0.92, steel: 0.56, ice: 0.39, bang: 0.93, tape: 0.23 }

// Synthesize short monophonic waveforms in memory for the Web Audio graph.
// No decoding, network requests or runtime sample files.
export function synthesize(kind: Voice) {
  const out = new Float32Array(Math.round(SAMPLE_RATE * duration[kind]))
  const rand = seeded(323)
  let low = 0, peak = 0
  const tau = Math.PI * 2
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE
    let v = 0
    for (const [frequency, amplitude, decay] of modes[kind])
      v += amplitude * Math.sin(tau * frequency * t) * Math.exp(-t / decay)
    const white = rand() * 2 - 1
    low += (white - low) * (kind === 'bang' ? 0.048 : 0.34)
    switch (kind) {
      case 'wood': v += 1.06 * low * Math.exp(-t / 0.007); break
      case 'rubber':
        v += Math.sin(tau * (82*t + 2.3 * (1 - Math.exp(-t / 0.016)))) * Math.exp(-t / 0.043)
        v += 0.42 * low * Math.exp(-t / 0.008)
        break
      case 'steel': v += 0.4 * white * Math.exp(-t / 0.007); break
      case 'ice': v += 0.42 * (white - low) * Math.exp(-t / 0.0037); break
      case 'bang':
        v += Math.sin(tau * (44*t + 3.4 * (1 - Math.exp(-t / 0.038)))) * Math.exp(-t / 0.104)
        v += 2.4 * low * Math.exp(-t / 0.075)
        break
      case 'tape': v += 0.87 * low * Math.exp(-t / 0.008)
    }
    v *= Math.min(1, i / 12, (out.length - i - 1) / 130)
    peak = Math.max(peak, Math.abs(v))
    out[i] = v
  }
  for (let i = 0; i < out.length; i++) out[i] *= balance[kind] / peak
  return out
}
