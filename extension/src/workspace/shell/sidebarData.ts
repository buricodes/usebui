import type { PanelPart } from '../parts/panelPart'

export type OutlineEntry = { order: number; text: string }

export function panelOutline(parts: PanelPart[]): OutlineEntry[] {
  return parts
    .flatMap((part) => (part.kind === 'heading' ? [part.text] : []))
    .map((text, order) => ({ order, text }))
}

export type PanelGlyphKind = 'table' | 'chart' | 'items' | 'gallery' | 'metric' | 'text'

const GLYPH_ORDER = ['table', 'chart', 'items', 'gallery', 'metric'] as const

export function panelGlyph(parts: PanelPart[]): PanelGlyphKind {
  const kinds = new Set<string>(parts.map((part) => part.kind))
  return GLYPH_ORDER.find((kind) => kinds.has(kind)) ?? 'text'
}
