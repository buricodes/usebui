import { motion } from 'motion/react'
import type { MotionValue } from 'motion/react'
import type { ReactNode } from 'react'

import { useCursorAnchor } from '@/cursor'
import { clamp } from '@/lib/geometry'

type CursorPanelProps = {
  icon: ReactNode
  title: string
  trailing?: ReactNode
  width: number
  x: MotionValue<number>
  y: MotionValue<number>
  children: ReactNode
}

export function CursorPanel({ icon, title, trailing, width, x, y, children }: CursorPanelProps) {
  const { ref, left, top } = useCursorAnchor(x, y, width)
  return (
    <motion.div
      ref={ref}
      className="pointer-events-none fixed top-0 left-0 z-[2147483646] rounded-2xl border border-white/10 bg-[#161618]/95 p-3 font-sans text-[13px] text-white shadow-2xl backdrop-blur-md"
      style={{ x: left, y: top, width }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.15 }}
    >
      <div className="flex items-center gap-2">
        {icon}
        <div className="min-w-0 flex-1 truncate font-medium">{title}</div>
        {trailing}
      </div>
      {children}
    </motion.div>
  )
}

export function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${className}`}
        style={{ width: `${Math.round(clamp(value, 0, 1) * 100)}%` }}
      />
    </div>
  )
}
