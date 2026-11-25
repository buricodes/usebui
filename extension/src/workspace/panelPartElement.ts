import { buiRoot } from '@/browser/dom'

const PANEL_PART_REF = /^P\d+\.(\d+)$/
const UI_TARGET = /^(panel|section):[\w-]+$/

export const panelRowTarget = (panelId: string) => `panel:${panelId}`
export const sectionTarget = (label: string) =>
  `section:${label.toLowerCase().replace(/\s+/g, '-')}`
export const PANELS_SECTION = 'Library'

export function panelUiElement(target: string): HTMLElement | null {
  const trimmed = target.trim()
  const partIndex = panelPartIndex(trimmed)
  if (partIndex !== null) return panelPartElement(partIndex)
  if (!UI_TARGET.test(trimmed)) return null
  return buiRoot()?.querySelector<HTMLElement>(`[data-bui-target="${trimmed}"]`) ?? null
}

export function isPanelUiTarget(target: string): boolean {
  const trimmed = target.trim()
  return panelPartIndex(trimmed) !== null || UI_TARGET.test(trimmed)
}

export function panelPartIndex(ref: string): number | null {
  const match = PANEL_PART_REF.exec(ref.trim())
  return match ? Number(match[1]) - 1 : null
}

export function panelPartElement(index: number): HTMLElement | null {
  return (
    buiRoot()?.querySelector<HTMLElement>(`[data-panel-flow] [data-part-index="${index}"]`) ?? null
  )
}
