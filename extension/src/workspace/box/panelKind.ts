import type { PanelPart } from '../parts/panelPart'

export type PanelKind = 'table' | 'chart' | 'items' | 'steps' | 'text'

const KIND_OF: Partial<Record<PanelPart['kind'], PanelKind>> = {
  table: 'table',
  chart: 'chart',
  metric: 'chart',
  items: 'items',
  gallery: 'items',
  steps: 'steps',
}

export const KIND_PATHS: Record<PanelKind, string> = {
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  chart: 'M5 19V11M10 19V6M15 19v-5M20 19V9M3 19h18',
  items: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  steps: 'M5 6h3v3H5zM5 15h3v3H5zM12 7.5h8M12 16.5h8',
  text: 'M5 6h14M5 10h14M5 14h10M5 18h7',
}

export function panelKindOf(parts: PanelPart[]): PanelKind {
  for (const part of parts) {
    const kind = KIND_OF[part.kind]
    if (kind) return kind
  }
  return 'text'
}
