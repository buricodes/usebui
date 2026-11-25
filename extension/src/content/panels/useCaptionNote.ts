import { useEffect } from 'react'

import { clearBubbleById, showBubble } from '@/lib/cursorBubble'

const HOLD_MS = 60_000

export function useCaptionNote(text: string | null) {
  useEffect(() => {
    if (!text) return
    const id = showBubble(text, HOLD_MS)
    return () => clearBubbleById(id)
  }, [text])
}
