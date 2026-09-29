import { useEffect } from 'react'
import type { MotionValue } from 'motion/react'

import { loadHandFont } from '@/annotation/handFont'
import { inkFor } from '@/annotation/ink'
import { Annotator } from '@/annotation/Annotator'
import type { AnnotatorAnchor } from '@/annotation/Annotator'
import { dismissErrorNotice } from '@/lib/errorNotice'
import type { ErrorNotice } from '@/lib/errorNotice'

const CHARS_PER_SECOND = 28
const FONT_SIZE = 20
const MAX_LINE_CHARS = 30
const CURSOR_SIZE = 18
const FADE_MS = 450
const REWRITE_DEBOUNCE_MS = 700
const READ_MS_PER_CHAR = 60
const MIN_VISIBLE_MS = 6000
const EXTRA_VISIBLE_MS_WHEN_STUCK = 5000

function wrapLines(text: string): string {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= MAX_LINE_CHARS) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  return lines.join('\n')
}

function noteText(notice: ErrorNotice): string {
  const { message } = notice.error
  return notice.unspokenText ? `${message} “${notice.unspokenText}”` : message
}

function visibleFor(text: string, retryable: boolean): number {
  const writeMs = (text.length / CHARS_PER_SECOND) * 1000
  const readMs = text.length * READ_MS_PER_CHAR
  return Math.max(MIN_VISIBLE_MS, writeMs + readMs) + (retryable ? 0 : EXTRA_VISIBLE_MS_WHEN_STUCK)
}

type ErrorNoteProps = {
  notice: ErrorNotice
  x: MotionValue<number>
  y: MotionValue<number>
}

export function ErrorNote({ notice, x, y }: ErrorNoteProps) {
  const text = noteText(notice)

  useEffect(() => {
    let annotator: Annotator | null = null
    let cancelled = false
    const cursor: AnnotatorAnchor = {
      rect: () => new DOMRect(x.get(), y.get(), CURSOR_SIZE, CURSOR_SIZE),
    }

    const write = setTimeout(
      async () => {
        await loadHandFont()
        if (cancelled) return
        const ink = inkFor(new DOMRect(x.get(), y.get(), CURSOR_SIZE, CURSOR_SIZE))
        annotator = new Annotator({ colour: ink.colour })
        annotator.note(cursor, {
          text: wrapLines(text),
          fontSize: FONT_SIZE,
          charsPerSecond: CHARS_PER_SECOND,
          halo: ink.busy ? ink.halo : undefined,
        })
      },
      notice.unspokenText ? REWRITE_DEBOUNCE_MS : 0,
    )

    const dismiss = setTimeout(
      () => dismissErrorNotice(notice.id),
      visibleFor(text, notice.error.retryable),
    )

    return () => {
      cancelled = true
      clearTimeout(write)
      clearTimeout(dismiss)
      const written = annotator
      if (!written) return
      for (const item of [...written.items]) written.fade(item, FADE_MS)
      setTimeout(() => written.destroy(), FADE_MS)
    }
  }, [text, notice.id, notice.error.retryable, notice.unspokenText, x, y])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') dismissErrorNotice(notice.id)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notice.id])

  return null
}
