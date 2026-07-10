import { useRef, useState } from 'react'

import { wait } from '@/lib/wait'
import { findByText } from '@/services/elementFinder'

const SCROLL_SETTLE_DELAY = 450
const HIGHLIGHT_DURATION = 2000

export function usePointToElement(moveTo: (x: number, y: number) => void) {
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null)
  const latestRequest = useRef(0)

  async function pointToElement(target: string): Promise<boolean> {
    const requestId = ++latestRequest.current

    const match = findByText(target)
    if (!match) return false

    match.element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    await wait(SCROLL_SETTLE_DELAY)

    if (latestRequest.current !== requestId) return true

    const rect = match.element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return false

    moveTo(rect.left + rect.width / 2, rect.top + rect.height / 2)
    setHighlightRect(rect)
    window.setTimeout(() => {
      if (latestRequest.current === requestId) setHighlightRect(null)
    }, HIGHLIGHT_DURATION)

    return true
  }

  return { highlightRect, pointToElement }
}
