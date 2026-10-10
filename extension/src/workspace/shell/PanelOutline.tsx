import type { MouseEvent } from 'react'

import { Button, Text } from '../kit'
import type { OutlineEntry } from './sidebarData'

function scrollToHeading(event: MouseEvent<HTMLElement>, order: number) {
  const root = event.currentTarget.getRootNode() as ParentNode
  root
    .querySelectorAll('[data-panel-flow] h3')
    [order]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function PanelOutline({ entries }: { entries: OutlineEntry[] }) {
  return (
    <div className="ml-[17px] flex flex-col gap-[1px] border-l border-solid border-white/10 pl-1.5">
      {entries.map((entry) => (
        <Button
          key={entry.order}
          variant="row"
          className="py-[5px]"
          onClick={(event) => scrollToHeading(event, entry.order)}
        >
          <Text variant="small" tone="soft" className="truncate">
            {entry.text}
          </Text>
        </Button>
      ))}
    </div>
  )
}
