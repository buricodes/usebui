import type { ReactNode } from 'react'

import { Button, Text } from '../kit'

type KeptPanelRowProps = {
  title: string
  meta: string
  leading: ReactNode
  active: boolean
  target: string
  onPick: () => void
  className?: string
}

export function KeptPanelRow(props: KeptPanelRowProps) {
  const { title, meta, leading, active, target, onPick, className } = props
  return (
    <Button
      variant="row"
      data-bui-target={target}
      onClick={onPick}
      title={title}
      aria-current={active || undefined}
      className={`${active ? 'bg-white/12' : ''} ${className ?? ''}`}
    >
      {leading}
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <Text variant="small" tone="body" className="truncate">
          {title}
        </Text>
        <Text variant="meta" tone="faint" className="truncate">
          {meta}
        </Text>
      </span>
    </Button>
  )
}
