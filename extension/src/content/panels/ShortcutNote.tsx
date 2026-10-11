import { useCallback } from 'react'
import type { MotionValue } from 'motion/react'

import { dismissShortcutNote } from '@/lib/shortcutNote'
import type { ShortcutNote as Note } from '@/lib/shortcutNote'

import { noteVisibleFor, useCursorNote } from './useCursorNote'

type ShortcutNoteProps = {
  note: Note
  x: MotionValue<number>
  y: MotionValue<number>
}

export function ShortcutNote({ note, x, y }: ShortcutNoteProps) {
  const onDone = useCallback(() => dismissShortcutNote(note.id), [note.id])
  useCursorNote({
    id: note.id,
    text: note.text,
    x,
    y,
    delayMs: 0,
    visibleMs: noteVisibleFor(note.text),
    onDone,
  })
  return null
}
