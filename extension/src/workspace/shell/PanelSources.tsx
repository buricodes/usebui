import { useState } from 'react'

import { Button, Text } from '../kit'
import { SiteIcon } from '../parts/cite/SiteIcon'
import { SidebarSection } from './SidebarSection'
import type { SourceRow } from './sidebarData'

const FOLDED_SOURCES = 5

export function PanelSources({ rows }: { rows: SourceRow[] }) {
  const [expanded, setExpanded] = useState(false)
  if (rows.length === 0) return null
  const shown = expanded ? rows : rows.slice(0, FOLDED_SOURCES)
  const hidden = rows.length - shown.length
  return (
    <SidebarSection label="Sources" count={rows.length}>
      {shown.map((row) => (
        <a
          key={row.url}
          href={row.url}
          target="_blank"
          rel="noopener noreferrer"
          title={row.title}
          className="flex items-center gap-[9px] rounded-[9px] px-2 py-[7px] no-underline hover:bg-white/6"
        >
          <SiteIcon icon={row.icon} site={row.site} size={14} />
          <Text variant="small" tone="body" className="min-w-0 flex-1 truncate">
            {row.title}
          </Text>
          <Text variant="meta" tone="faint" className="flex-none">
            {row.tag}
          </Text>
        </a>
      ))}
      {hidden > 0 && (
        <Button variant="ghost" className="w-fit" onClick={() => setExpanded(true)}>
          Show {hidden} more
        </Button>
      )}
    </SidebarSection>
  )
}
