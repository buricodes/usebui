import type { MotionValue } from 'motion/react'

import { useErrorNotice } from '@/lib/errorNotice'

import { ErrorNote } from './ErrorNote'

export function CursorNotes({ x, y }: { x: MotionValue<number>; y: MotionValue<number> }) {
  const errorNotice = useErrorNotice()
  return errorNotice && <ErrorNote key={errorNotice.id} notice={errorNotice} x={x} y={y} />
}
