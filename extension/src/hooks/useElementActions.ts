import { useRef, useState } from 'react'

import { CURSOR_GLIDE_DURATION_MS, wait } from '@/lib/timing'
import { isPronounTarget } from '@/services/buiAi/targetReference'
import { resolveElementByText } from '@/services/elementFinder'

const SCROLL_SETTLE_DELAY = 450
const HIGHLIGHT_DURATION = 2000
const CLICK_PRESS_DURATION = 150
const RIPPLE_DURATION = 500

type LocateResult =
  | { status: 'found'; requestId: number; element: HTMLElement; rect: DOMRect }
  | { status: 'stale' }
  | { status: 'not-found' }

type Point = { x: number; y: number }

export function useElementActions(moveTo: (x: number, y: number) => void) {
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null)
  const [ripple, setRipple] = useState<Point | null>(null)
  const [cursorPressed, setCursorPressed] = useState(false)
  const latestRequest = useRef(0)
  const lastElement = useRef<HTMLElement | null>(null)

  function resolveElement(target: string): HTMLElement | null {
    const normalized = target.trim().toLowerCase()
    if (isPronounTarget(normalized)) return lastElement.current

    return resolveElementByText(target)
  }

  function flashHighlight(rect: DOMRect, requestId: number) {
    setHighlightRect(rect)
    window.setTimeout(() => {
      if (latestRequest.current === requestId) setHighlightRect(null)
    }, HIGHLIGHT_DURATION)
  }

  function triggerRipple(point: Point) {
    setRipple(point)
    window.setTimeout(() => setRipple(null), RIPPLE_DURATION)
  }

  async function locateAndSettle(target: string): Promise<LocateResult> {
    const requestId = ++latestRequest.current

    const element = resolveElement(target)
    if (!element) return { status: 'not-found' }

    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    await wait(SCROLL_SETTLE_DELAY)

    if (latestRequest.current !== requestId) return { status: 'stale' }

    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { status: 'not-found' }

    lastElement.current = element
    return { status: 'found', requestId, element, rect }
  }

  function revealLocated(located: Extract<LocateResult, { status: 'found' }>) {
    moveTo(located.rect.left + located.rect.width / 2, located.rect.top + located.rect.height / 2)
    flashHighlight(located.rect, located.requestId)
  }

  async function pointToElement(target: string): Promise<boolean> {
    const located = await locateAndSettle(target)
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    revealLocated(located)
    return true
  }

  async function scrollToElement(target: string): Promise<boolean> {
    const normalized = target.trim().toLowerCase()

    if (normalized === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return true
    }

    if (normalized === 'bottom') {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
      return true
    }

    const located = await locateAndSettle(target)
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    flashHighlight(located.rect, located.requestId)
    return true
  }

  async function clickElement(target: string): Promise<boolean> {
    const located = await locateAndSettle(target)
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    revealLocated(located)
    await wait(CURSOR_GLIDE_DURATION_MS)
    if (latestRequest.current !== located.requestId) return true

    setCursorPressed(true)
    await wait(CLICK_PRESS_DURATION)
    setCursorPressed(false)
    if (latestRequest.current !== located.requestId) return true

    located.element.click()
    triggerRipple({
      x: located.rect.left + located.rect.width / 2,
      y: located.rect.top + located.rect.height / 2,
    })
    return true
  }

  return { highlightRect, ripple, cursorPressed, pointToElement, scrollToElement, clickElement }
}
