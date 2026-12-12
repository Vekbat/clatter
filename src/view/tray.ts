import { links, materials, shapes } from '../sim/model'
import type { Shape, Material, Link } from '../sim/model'
import { art, icon, illustrate } from './icons'

export const tools = ['hand', 'freeze', 'eraser', 'bang'] as const
export type Tool = typeof tools[number] | Shape | Link
export const $ = <T extends HTMLElement = HTMLElement>(s: string): T => document.querySelector<T>(s)!
export const button = (id: string) => $<HTMLButtonElement>('#' + id)

export function tray() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) el.outerHTML = icon(el.dataset.icon!)
  for (const [section, names] of [
    ['pieces', shapes.slice(0, 4)], ['materials', materials], ['attach', ['peg', ...links]], ['tools', tools],
  ] as const) {
    const attr = section === 'materials' ? 'data-mat' : 'data-tool'
    $('#' + section + ' .rack').innerHTML = names.map(name =>
      `<button ${attr}="${name}" aria-pressed="false">${art(name)}<span>${name[0].toUpperCase() + name.slice(1)}</span></button>`).join('')
  }
  selectTool('hand'); selectMaterial('wood')
}
export function selectTool(tool: Tool) {
  for (const el of document.querySelectorAll<HTMLElement>('[data-tool]')) {
    el.setAttribute('aria-pressed', String(el.dataset.tool === tool))
  }
}
export function selectMaterial(material: Material, angle = 0) {
  for (const el of document.querySelectorAll<HTMLElement>('[data-mat]')) {
    el.setAttribute('aria-pressed', String(el.dataset.mat === material))
  }
  illustrate(material, angle)
}
