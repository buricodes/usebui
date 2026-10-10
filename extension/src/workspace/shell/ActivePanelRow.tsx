import { useState } from 'react'
import type { ReactNode } from 'react'

import { Button } from '../kit'
import { FoldArrow } from './FoldArrow'
import { KeptPanelRow } from './KeptPanelRow'
import { PanelOutline } from './PanelOutline'
import type { OutlineEntry } from './sidebarData'

type ActivePanelRowProps = {
  title: string
  meta: string
  leading: ReactNode
  target: string
  outline: OutlineEntry[]
  onPick: () => void
}

export function ActivePanelRow({ outline, ...row }: ActivePanelRowProps) {
  const [open, setOpen] = useState(true)
  if (outline.length === 0) return <KeptPanelRow {...row} active />
  return (
    <div className="flex flex-col gap-[3px]">
      <div className="relative">
        <KeptPanelRow {...row} active className="pr-8" />
        <Button
          variant="icon"
          aria-expanded={open}
          aria-label={open ? 'Hide what is in this panel' : 'Show what is in this panel'}
          className="absolute top-1/2 right-1 h-6 w-6 -translate-y-1/2"
          onClick={() => setOpen(!open)}
        >
          <FoldArrow open={open} />
        </Button>
      </div>
      {open && <PanelOutline entries={outline} />}
    </div>
  )
}
