import { $, button } from './tray'
import { icon } from './icons'

export type Item = { text: string; action: () => void; active?: boolean; glyph?: string }

export function menu(trigger: string, id: string, items: () => Item[]) {
  const opener = button(trigger), popup = $('#' + id)
  function close() {
    popup.hidden = true
    opener.setAttribute('aria-expanded', 'false')
  }
  close()
  function open() {
    opener.setAttribute('aria-expanded', 'true')
    popup.replaceChildren(...items().map(({text, action, active, glyph}) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('role', 'menuitem')
      if (active) b.setAttribute('aria-current', 'true')
      b.innerHTML = icon(glyph || 'check', 18)
      if (!glyph) b.querySelector('svg')!.classList.add('check')
      b.append(text)
      b.onclick = () => { close(); action() }
      return b
    }))
    popup.hidden = false
    popup.querySelector('button')?.focus({preventScroll: true})
  }
  opener.onclick = () => popup.hidden ? open() : close()
  document.addEventListener('pointerdown', e => {
    if (!popup.contains(e.target as Node) && !opener.contains(e.target as Node)) close()
  })
  document.addEventListener('focusin', e => {
    if (!popup.contains(e.target as Node) && !opener.contains(e.target as Node)) close()
  })
  popup.onkeydown = e => {
    if (e.key === 'Escape') { close(); opener.focus(); e.stopPropagation() }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const buttons = Array.from(popup.querySelectorAll('button'))
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
      buttons[(i + (e.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length]?.focus()
      e.preventDefault()
    }
  }
}
