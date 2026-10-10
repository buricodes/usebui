import type { CSSProperties, ReactNode } from 'react'

import { chipClass } from './styles'
import type { ChipTone } from './styles'

type ChipProps = { tone: ChipTone; className?: string; style?: CSSProperties; children: ReactNode }

export function Chip({ tone, className, style, children }: ChipProps) {
  return (
    <span className={`${chipClass(tone)} ${className ?? ''}`} style={style}>
      {children}
    </span>
  )
}
