import { useState } from 'react'
import type { FocusEvent, MouseEvent } from 'react'

import type { PanelCitation } from '@/types/api/models.generated'

import { chipClass } from '../../kit'
import { CARD_WIDTH, CitationCard } from './CitationCard'
import { popoverAlign } from './popoverAlign'
import type { PopoverAlign } from './popoverAlign'
import { SiteIcon } from './SiteIcon'

const BOUNDS_SELECTOR = '[data-panel-flow], [data-panel-footer]'

function alignFor(chip: HTMLElement): PopoverAlign {
  const bounds = chip.closest(BOUNDS_SELECTOR)?.getBoundingClientRect()
  return bounds ? popoverAlign(chip.getBoundingClientRect(), bounds, CARD_WIDTH) : 'start'
}

type SourcesChipProps = { citations: PanelCitation[]; above?: boolean; label?: string }

export function SourcesChip({ citations, above, label }: SourcesChipProps) {
  const [align, setAlign] = useState<PopoverAlign | null>(null)
  const [first] = citations
  if (!first) return null

  const open = (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) =>
    setAlign(alignFor(event.currentTarget))
  return (
    <span
      className="relative mx-0.5 inline-flex align-[-2px]"
      onMouseEnter={open}
      onMouseLeave={() => setAlign(null)}
      onFocus={open}
      onBlur={() => setAlign(null)}
    >
      <a
        href={first.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${chipClass('quiet')} max-w-[180px] px-1.5 py-[4px] no-underline hover:bg-white/16 hover:text-white`}
      >
        <SiteIcon icon={first.icon} site={first.site} size={11} />
        <span className="truncate">{label ?? first.site}</span>
        {citations.length > 1 && <span className="opacity-65">+{citations.length - 1}</span>}
      </a>
      {align && <CitationCard citations={citations} align={align} above={above} />}
    </span>
  )
}
