import type { CSSProperties, ReactNode } from 'react'

import { textClass } from './styles'
import type { TextTone, TextVariant } from './tokens'

type TextTag = 'span' | 'p' | 'div' | 'h3' | 'strong' | 'figcaption'

type TextProps = {
  variant: TextVariant
  tone?: TextTone
  as?: TextTag
  className?: string
  style?: CSSProperties
  children: ReactNode
}

export function Text({
  variant,
  tone = 'inherit',
  as: Tag = 'span',
  className,
  style,
  children,
}: TextProps) {
  return (
    <Tag className={`m-0 ${textClass(variant, tone)} ${className ?? ''}`} style={style}>
      {children}
    </Tag>
  )
}
