import { useEffect } from 'react'
import type { MotionValue } from 'motion/react'

import { loadHandFont } from '@/annotation/handFont'
import { inkFor } from '@/annotation/ink'
import { Annotator } from '@/annotation/Annotator'
import type { AnnotatorAnchor } from '@/annotation/Annotator'

const CHARS_PER_SECOND = 28
const FONT_SIZE = 20
const MAX_LINE_CHARS = 30
const CURSOR_SIZE = 18
const FADE_MS = 450
const READ_MS_PER_CHAR = 60
const MIN_VISIBLE_MS = 6000

function wrapLine(line: string): string[] {
  const lines: string[] = []
  for (const word of line.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= MAX_LINE_CHARS) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  return lines
}

function wrapLines(text: string): string {
  return text
    .split('\n')
    .map((line) => wrapLine(line).join('\n'))
    .join('\n')
}

export function noteVisibleFor(text: string): number {
  const writeMs = (text.length / CHARS_PER_SECOND) * 1000
  return Math.max(MIN_VISIBLE_MS, writeMs + text.length * READ_MS_PER_CHAR)
}

type CursorNote = {
  id: string
  text: string
  x: MotionValue<number>
  y: MotionValue<number>
  delayMs: number
  visibleMs: number
  onDone: () => void
}

export function useCursorNote({ id, text, x, y, delayMs, visibleMs, onDone }: CursorNote) {
  useEffect(() => {
    let annotator: Annotator | null = null
    let cancelled = false
    const cursorRect = () => new DOMRect(x.get(), y.get(), CURSOR_SIZE, CURSOR_SIZE)
    const cursor: AnnotatorAnchor = { rect: cursorRect }

    async function writeNote() {
      await loadHandFont()
      if (cancelled) return
      const ink = inkFor(cursorRect())
      annotator = new Annotator({ colour: ink.colour })
      annotator.note(cursor, {
        text: wrapLines(text),
        fontSize: FONT_SIZE,
        charsPerSecond: CHARS_PER_SECOND,
        halo: ink.busy ? ink.halo : undefined,
      })
    }

    const write = setTimeout(() => void writeNote(), delayMs)
    const dismiss = setTimeout(onDone, visibleMs)

    return () => {
      cancelled = true
      clearTimeout(write)
      clearTimeout(dismiss)
      const written = annotator
      if (!written) return
      for (const item of [...written.items]) written.fade(item, FADE_MS)
      setTimeout(() => written.destroy(), FADE_MS)
    }
  }, [id, text, x, y, delayMs, visibleMs, onDone])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onDone()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onDone])
}
