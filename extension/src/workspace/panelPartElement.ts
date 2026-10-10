import { buiRoot } from '@/browser/dom'

const PANEL_PART_REF = /^P\d+\.(\d+)$/
const UI_TARGET = /^(panel|conversation|section):[\w-]+$/

export const panelRowTarget = (panelId: string) => `panel:${panelId}`
export const conversationRowTarget = (conversationId: string) => `conversation:${conversationId}`
export const sectionTarget = (label: string) =>
  `section:${label.toLowerCase().replace(/\s+/g, '-')}`
export const CONVERSATIONS_SECTION = 'Conversations'
export const PANELS_SECTION = 'Panels here'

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

export function flashPanelPart(element: HTMLElement) {
  element.animate(
    [
      { boxShadow: '0 0 0 2px rgba(245, 211, 63, 0.9)', borderRadius: '14px' },
      { boxShadow: '0 0 0 2px rgba(245, 211, 63, 0)', borderRadius: '14px' },
    ],
    { duration: 1800, easing: 'ease-out' },
  )
}
