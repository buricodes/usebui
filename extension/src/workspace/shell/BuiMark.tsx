import { useId } from 'react'

export function BuiMark({ size }: { size: number }) {
  const gradientId = `bui-mark-${useId()}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      className="flex-none -rotate-[32deg] drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="0"
          y1="0"
          x2="1"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop offset="0" className="bui-cursor-grad-awake-1" />
          <stop offset=".45" className="bui-cursor-grad-awake-2" />
          <stop offset="1" className="bui-cursor-grad-awake-3" />
        </linearGradient>
      </defs>
      <polygon
        points="12,4 20,19 4,19"
        fill={`url(#${gradientId})`}
        stroke={`url(#${gradientId})`}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="9.3" cy="13.6" r="1" fill="var(--bui-ink)" />
      <circle cx="14.7" cy="13.6" r="1" fill="var(--bui-ink)" />
      <path
        d="M9.6 16.3 Q12 18 14.4 16.3"
        fill="none"
        stroke="var(--bui-ink)"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  )
}
