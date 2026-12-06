import { useCallback } from 'react'
import type { MotionValue } from 'motion/react'

import { dismissErrorNotice } from '@/lib/errorNotice'
import type { ErrorNotice } from '@/lib/errorNotice'

import { noteVisibleFor, useCursorNote } from './useCursorNote'

const REWRITE_DEBOUNCE_MS = 700
const EXTRA_VISIBLE_MS_WHEN_STUCK = 5000

function noteText(notice: ErrorNotice): string {
  const { message } = notice.error
  return notice.unspokenText ? `${message} “${notice.unspokenText}”` : message
}

type ErrorNoteProps = {
  notice: ErrorNotice
  x: MotionValue<number>
  y: MotionValue<number>
}

export function ErrorNote({ notice, x, y }: ErrorNoteProps) {
  const text = noteText(notice)
  const onDone = useCallback(() => dismissErrorNotice(notice.id), [notice.id])
  useCursorNote({
    id: notice.id,
    text,
    x,
    y,
    delayMs: notice.unspokenText ? REWRITE_DEBOUNCE_MS : 0,
    visibleMs: noteVisibleFor(text) + (notice.error.retryable ? 0 : EXTRA_VISIBLE_MS_WHEN_STUCK),
    onDone,
  })
  return null
}
