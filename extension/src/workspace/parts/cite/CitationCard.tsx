import type { PanelCitation } from '@/types/api/models.generated'

import { Text } from '../../kit'
import type { PopoverAlign } from './popoverAlign'
import { SiteIcon } from './SiteIcon'

export const CARD_WIDTH = 320

type CitationCardProps = { citations: PanelCitation[]; align: PopoverAlign; above?: boolean }

export function CitationCard({ citations, align, above }: CitationCardProps) {
  return (
    <span
      role="tooltip"
      className={`absolute z-20 block ${above ? 'bottom-full pb-1.5' : 'top-full pt-1.5'} ${align === 'start' ? 'left-0' : 'right-0'}`}
      style={{ width: CARD_WIDTH }}
    >
      <span className="block max-h-[360px] overflow-y-auto rounded-[14px] border border-white/10 bg-[#1d1f20] shadow-[0_12px_32px_rgba(0,0,0,.45)]">
        {citations.map((citation) => (
          <a
            key={citation.id}
            href={citation.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col gap-1.5 border-b border-white/8 px-3.5 py-3 no-underline last:border-b-0 hover:bg-white/5"
          >
            <Text variant="meta" tone="muted" className="flex items-center gap-2">
              <SiteIcon icon={citation.icon} site={citation.site} size={14} />
              <span className="truncate">{citation.site}</span>
            </Text>
            <Text variant="emphasis" tone="strong" className="line-clamp-2">
              {citation.title}
            </Text>
          </a>
        ))}
      </span>
    </span>
  )
}
