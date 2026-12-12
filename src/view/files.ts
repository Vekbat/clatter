import { readFile } from '../sim/schema'
import type { BoardFile } from '../sim/schema'
import { menu } from './menu'
import { $ } from './tray'

function download(file: BoardFile) {
  const stem = file.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const blob = new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = (stem || 'board') + '.clatter.json'
  document.body.append(a)
  a.click()
  a.remove()
  // Give Safari time to hand the URL to its download manager.
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

export function files(current: () => BoardFile, open: (data: BoardFile) => void, tip: (text: string) => void) {
  const input = $<HTMLInputElement>('#import-file')
  input.onchange = async () => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return tip('Choose a Clatter file smaller than 2 MB.')
    try {
      const data = readFile(JSON.parse(await file.text()))
      open(data)
    } catch (error) {
      if (error instanceof SyntaxError) tip('Couldn’t read the JSON in this file.')
      else tip(error instanceof Error ? error.message : 'Couldn’t open this board.')
    }
  }
  menu('file', 'file-menu', () => [
    { text: 'Export board', glyph: 'save', action: () => download(current()) },
    { text: 'Import board…', glyph: 'load', action: () => input.click() },
  ])
}
