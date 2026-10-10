import { useState } from 'react'
import type { ReactNode } from 'react'

import { Button, Text } from '../kit'
import { sectionTarget } from '../panelPartElement'
import { FoldArrow } from './FoldArrow'

const folded = new Set<string>()

type SidebarSectionProps = { label: string; count?: number; children: ReactNode }

export function SidebarSection({ label, count, children }: SidebarSectionProps) {
  const [open, setOpen] = useState(() => !folded.has(label))
  const toggle = () => {
    if (open) folded.add(label)
    else folded.delete(label)
    setOpen(!open)
  }
  return (
    <div className="flex flex-col gap-[3px]">
      <Button
        variant="section"
        aria-expanded={open}
        data-bui-target={sectionTarget(label)}
        onClick={toggle}
      >
        <Text variant="label" tone="faint" className="flex-1">
          {label}
        </Text>
        {count !== undefined && count > 0 && (
          <Text variant="meta" tone="faint">
            {count}
          </Text>
        )}
        <FoldArrow open={open} />
      </Button>
      {open && children}
    </div>
  )
}
