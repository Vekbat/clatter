import { HEIGHT, WIDTH, dimensions, distance, links, materials, shapes, snaphole } from './model'
import type { Board, Connector, End, Piece } from './model'

export const MAX_PIECES = 600
export const MAX_LINKS = 900
export type Saved = { board: Board; paused: boolean; slow: boolean; start: Board; pendingStart: boolean }

function requireData(ok: unknown, message = 'This file is not a Clatter board.'): asserts ok {
  if (!ok) throw new Error(message)
}
function record(v: unknown): asserts v is Record<string, unknown> {
  requireData(typeof v === 'object' && v !== null && !Array.isArray(v))
}
function numeric(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
}

// Copy only expected fields. Never give a user-supplied handle or binary blob to Rapier.
export function readBoard(data: unknown): Board {
  record(data)
  requireData(data.version === 1 && typeof data.name === 'string' && data.name.length <= 80)
  requireData(typeof data.gravity === 'boolean' && Array.isArray(data.pieces) && Array.isArray(data.connectors))
  requireData(data.pieces.length <= MAX_PIECES && data.connectors.length <= MAX_LINKS, 'This board is too large.')
  const ids = new Set<number>()
  function claim(id: unknown) {
    requireData(numeric(id, 1, 1e9) && Number.isInteger(id) && !ids.has(id), 'Invalid or repeated item ID.')
    ids.add(id)
  }
  const byId = new Map<number, Piece>()
  const pieces = data.pieces.map((p: Piece) => {
    record(p)
    claim(p.id)
    requireData(materials.includes(p.material) && shapes.includes(p.shape) && [0, 1, 2].includes(p.size))
    requireData(numeric(p.x, 0, WIDTH) && numeric(p.y, 0, HEIGHT) && numeric(p.angle, -100, 100),
      'A piece is outside the frame.')
    requireData(numeric(p.vx, -1000, 1000) && numeric(p.vy, -1000, 1000) && numeric(p.spin, -1e4, 1e4))
    requireData(typeof p.fixed === 'boolean')
    if (p.shape === 'peg') requireData(p.fixed && distance(p, snaphole(p)) === 0)
    const { id, shape, material, size, x, y, angle, fixed, vx, vy, spin } = p
    const copy = { id, shape, material, size, x, y, angle, fixed, vx, vy, spin }
    byId.set(id, copy)
    return copy
  })
  function endpoint(e: End) {
    record(e)
    requireData(numeric(e.x, -WIDTH, WIDTH) && numeric(e.y, -HEIGHT, HEIGHT))
    if (e.id === 0) requireData(distance(e, snaphole(e)) === 0, 'A wall anchor is off the grid.')
    else {
      const part = byId.get(e.id)
      requireData(part, 'A connector has a missing piece.')
      const { w, h } = dimensions(part)
      requireData(Math.abs(e.x) <= w / 2 + 0.4 && Math.abs(e.y) <= h / 2 + 0.4)
    }
    return { id: e.id, x: e.x, y: e.y }
  }
  const connectors = data.connectors.map((j: Connector) => {
    record(j)
    claim(j.id)
    requireData(links.includes(j.kind) && numeric(j.length, j.kind === 'pin' ? 0 : 0.04, 24))
    const a = endpoint(j.a), b = endpoint(j.b)
    requireData(a.id !== b.id || (j.kind !== 'pin' && !a.id), 'A connector cannot join a piece to itself.')
    return { id: j.id, kind: j.kind, a, b, length: j.length }
  })
  return { version: 1, name: data.name, gravity: data.gravity, pieces, connectors }
}

export function readSave(data: unknown): Saved {
  record(data)
  return { board: readBoard(data.board), start: readBoard(data.start),
    paused: data.paused === true, slow: data.slow === true,
    pendingStart: data.paused === true && data.pendingStart === true }
}

// A portable file is a single frame and its playback settings. Importing
// establishes that frame as the new Reset point, with no private undo data.
export type BoardFile = Board & { paused: boolean; slow: boolean }
export function readFile(data: unknown): BoardFile {
  record(data)
  requireData(data.paused === undefined || typeof data.paused === 'boolean')
  requireData(data.slow === undefined || typeof data.slow === 'boolean')
  return { ...readBoard(data), paused: data.paused === true, slow: data.slow === true }
}
