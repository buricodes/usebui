import type { PanelCitation } from '@/types/api/models.generated'

import type { PanelView } from '../panelRun'
import type { PanelPart } from '../parts/panelPart'

export type OutlineEntry = { order: number; text: string }

export type SourceRow = {
  url: string
  title: string
  site: string
  icon?: string
  tag: 'This page' | 'Read' | 'Web'
}

export function panelOutline(parts: PanelPart[]): OutlineEntry[] {
  return parts
    .flatMap((part) => (part.kind === 'heading' ? [part.text] : []))
    .map((text, order) => ({ order, text }))
}

function rowOf(page: PanelCitation, tag: SourceRow['tag']): SourceRow {
  return { url: page.url, title: page.title, site: page.site, icon: page.icon, tag }
}

export function panelSources(view: Pick<PanelView, 'source' | 'read' | 'web'>): SourceRow[] {
  const { source } = view
  const rows: SourceRow[] = source.url
    ? [
        {
          url: source.url,
          title: source.title,
          site: source.site ?? source.host,
          icon: source.icon,
          tag: 'This page',
        },
      ]
    : []
  rows.push(
    ...view.read.map((page) => rowOf(page, 'Read')),
    ...view.web.map((page) => rowOf(page, 'Web')),
  )
  const seen = new Set<string>()
  return rows.filter((row) => !seen.has(row.url) && seen.add(row.url))
}

export type PanelGlyphKind = 'table' | 'chart' | 'items' | 'gallery' | 'metric' | 'text'

const GLYPH_ORDER = ['table', 'chart', 'items', 'gallery', 'metric'] as const

export function panelGlyph(parts: PanelPart[]): PanelGlyphKind {
  const kinds = new Set<string>(parts.map((part) => part.kind))
  return GLYPH_ORDER.find((kind) => kinds.has(kind)) ?? 'text'
}

export function siteIconFor(host: string): string | undefined {
  return host && host.includes('.') ? `https://${host}/favicon.ico` : undefined
}
