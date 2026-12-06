import { useCallback } from 'react'
import type { MotionValue } from 'motion/react'

import { clearBubbleById, useCursorBubble } from '@/lib/cursorBubble'
import type { Bubble } from '@/lib/cursorBubble'

import { useCursorNote } from './useCursorNote'

const HELD_BY_BUBBLE_MS = 10 * 60_000

type CursorPoint = { x: MotionValue<number>; y: MotionValue<number> }

function WrittenCaption({ caption, x, y }: CursorPoint & { caption: Bubble }) {
  const onDone = useCallback(() => clearBubbleById(caption.id), [caption.id])
  useCursorNote({
    id: caption.id,
    text: caption.text,
    x,
    y,
    delayMs: 0,
    visibleMs: HELD_BY_BUBBLE_MS,
    onDone,
  })
  return null
}

export function CaptionNote({ x, y }: CursorPoint) {
  const caption = useCursorBubble()
  return caption ? <WrittenCaption key={caption.id} caption={caption} x={x} y={y} /> : null
}
