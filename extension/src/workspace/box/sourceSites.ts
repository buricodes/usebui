import type { PanelCitation } from '@/types/api/models.generated'

export type SourceSite = { site: string; url: string }

const SHOWN_SITES = 5

export function sourceSites(citations: PanelCitation[]): { shown: SourceSite[]; more: number } {
  const seen = new Map<string, SourceSite>()
  for (const citation of citations) {
    const site = citation.site || new URL(citation.url).hostname
    if (!seen.has(site)) seen.set(site, { site, url: citation.url })
  }
  const all = [...seen.values()]
  return { shown: all.slice(0, SHOWN_SITES), more: Math.max(0, all.length - SHOWN_SITES) }
}
