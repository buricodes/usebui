import type { PanelCitation } from '@/types/api/models.generated'

import { accentAt, Text } from '../kit'
import { sourceSites } from './sourceSites'

export function SourceChips({
  citations,
  reading,
}: {
  citations: PanelCitation[]
  reading?: boolean
}) {
  const { shown, more } = sourceSites(citations)
  if (shown.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 pb-4">
      {shown.map((entry, index) => (
        <a
          key={entry.site}
          href={entry.url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 rounded-full border border-solid border-white/8 bg-white/6 px-2.5 py-1 text-white/75 no-underline hover:bg-white/10 hover:text-white"
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: accentAt(index + 1) }} />
          <Text variant="meta">
            {entry.site}
            {reading ? ' ✓' : ''}
          </Text>
        </a>
      ))}
      {more > 0 && (
        <Text variant="meta" tone="faint" className="pl-1">
          +{more} more
        </Text>
      )}
    </div>
  )
}
