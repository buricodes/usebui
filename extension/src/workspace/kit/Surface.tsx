import type { ReactNode } from 'react'

type SurfaceProps = {
  tint: string
  solid?: boolean
  className?: string
  children: ReactNode
}

export function Surface({ tint, solid, className, children }: SurfaceProps) {
  const look = solid ? { background: tint } : { background: `${tint}24`, borderColor: `${tint}52` }
  return (
    <div
      className={`flex flex-col ${solid ? 'rounded-[20px] p-[18px] text-[#1a1a1a]' : 'rounded-[14px] border border-solid px-3 py-[11px]'} ${className ?? ''}`}
      style={look}
    >
      {children}
    </div>
  )
}
