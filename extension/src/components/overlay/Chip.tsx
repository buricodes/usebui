import type { ReactNode } from 'react'

type ChipProps = {
  background: string
  textColor?: string
  outline?: boolean
  pill?: boolean
  children: ReactNode
  className?: string
}

export function Chip({
  background,
  textColor,
  outline,
  pill = true,
  children,
  className,
}: ChipProps) {
  return (
    <span
      className={`flex items-center gap-[7px] font-medium ${pill ? 'rounded-full px-[13px] py-2' : 'rounded-xl px-3 py-2.5'} text-[12.5px] leading-none ${className ?? ''}`}
      style={{
        background,
        color: textColor ?? '#1a1a1a',
        border: outline ? '1px solid rgba(255,255,255,.16)' : undefined,
      }}
    >
      {children}
    </span>
  )
}
