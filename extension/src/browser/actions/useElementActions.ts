import { useRef, useState } from 'react'

import { CURSOR_ANTICIPATE_DURATION_MS, wait } from '@/lib/timing'
import {
  dispatchPointerClick,
  fillElementValue,
  readElementValue,
} from '@/browser/actions/elementFiller'
import { resolveByRef } from '@/browser/context'
import { toRef } from '@/browser/context/domTree'
import { readRelatedStatusText } from '@/verification/readRelatedStatusText'

const MAX_SCROLL_SETTLE_MS = 450
const SCROLL_POLL_MS = 50
const CLICK_PRESS_DURATION = 80
const RIPPLE_DURATION = 500
const FILL_CONFIRM_DELAY_MS = 100
const REF_TARGET_PATTERN = /^#?\d+$/

function resolveTarget(target: string): HTMLElement | null {
  const trimmed = target.trim()
  return REF_TARGET_PATTERN.test(trimmed) ? resolveByRef(toRef(trimmed)) : null
}

export type FillResult = { found: boolean; valueConfirmed: boolean }

type LocateResult =
  | { status: 'found'; requestId: number; element: HTMLElement; rect: DOMRect }
  | { status: 'stale' }
  | { status: 'not-found' }

type Point = { x: number; y: number }

function isFullyOnScreen(rect: DOMRect): boolean {
  return (
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.bottom <= window.innerHeight &&
    rect.right <= window.innerWidth
  )
}

async function waitForScrollToStop(element: HTMLElement) {
  let last = element.getBoundingClientRect().top
  for (let waited = 0; waited < MAX_SCROLL_SETTLE_MS; waited += SCROLL_POLL_MS) {
    await wait(SCROLL_POLL_MS)
    const top = element.getBoundingClientRect().top
    if (Math.abs(top - last) < 1) return
    last = top
  }
}

export function useElementActions(moveTo: (x: number, y: number) => number) {
  const [ripple, setRipple] = useState<Point | null>(null)
  const [cursorPressed, setCursorPressed] = useState(false)
  const [isAnticipating, setIsAnticipating] = useState(false)
  const latestRequest = useRef(0)

  async function anticipate() {
    setIsAnticipating(true)
    await wait(CURSOR_ANTICIPATE_DURATION_MS)
    setIsAnticipating(false)
  }

  async function readRelatedStatus(target: string): Promise<string | undefined> {
    const element = resolveTarget(target)
    return element ? readRelatedStatusText(element) : undefined
  }

  function triggerRipple(point: Point) {
    setRipple(point)
    window.setTimeout(() => setRipple(null), RIPPLE_DURATION)
  }

  async function settleOnElement(
    element: HTMLElement,
    requestId: number,
  ): Promise<{ status: 'settled'; rect: DOMRect } | { status: 'stale' } | { status: 'not-found' }> {
    if (!isFullyOnScreen(element.getBoundingClientRect())) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      await waitForScrollToStop(element)
    }

    if (latestRequest.current !== requestId) return { status: 'stale' }

    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { status: 'not-found' }

    return { status: 'settled', rect }
  }

  async function locateAndSettle(target: string): Promise<LocateResult> {
    const requestId = ++latestRequest.current

    const element = resolveTarget(target)
    if (!element) return { status: 'not-found' }

    const settled = await settleOnElement(element, requestId)
    if (settled.status !== 'settled') return settled

    return { status: 'found', requestId, element, rect: settled.rect }
  }

  async function moveCursorTo(
    located: Extract<LocateResult, { status: 'found' }>,
  ): Promise<number> {
    await anticipate()
    if (latestRequest.current !== located.requestId) return 0

    return moveTo(
      located.rect.left + located.rect.width / 2,
      located.rect.top + located.rect.height / 2,
    )
  }

  async function revealResult(located: LocateResult): Promise<boolean> {
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    await moveCursorTo(located)
    return true
  }

  async function pointToElement(target: string): Promise<boolean> {
    return revealResult(await locateAndSettle(target))
  }

  async function scrollToElement(target: string): Promise<boolean> {
    const located = await locateAndSettle(target)
    return located.status !== 'not-found'
  }

  async function clickResult(located: LocateResult): Promise<boolean> {
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    await wait(await moveCursorTo(located))
    if (latestRequest.current !== located.requestId) return true

    setCursorPressed(true)
    await wait(CLICK_PRESS_DURATION)
    setCursorPressed(false)
    if (latestRequest.current !== located.requestId) return true

    const rect = located.element.getBoundingClientRect()
    dispatchPointerClick(located.element, rect.left + rect.width / 2, rect.top + rect.height / 2)
    triggerRipple({
      x: located.rect.left + located.rect.width / 2,
      y: located.rect.top + located.rect.height / 2,
    })
    return true
  }

  async function clickElement(target: string): Promise<boolean> {
    return clickResult(await locateAndSettle(target))
  }

  async function fillElement(target: string, value: string): Promise<FillResult> {
    const located = await locateAndSettle(target)
    if (located.status === 'not-found') return { found: false, valueConfirmed: false }
    if (located.status === 'stale') return { found: true, valueConfirmed: false }

    await wait(await moveCursorTo(located))
    if (latestRequest.current !== located.requestId) return { found: true, valueConfirmed: false }

    setCursorPressed(true)
    await wait(CLICK_PRESS_DURATION)
    setCursorPressed(false)
    if (latestRequest.current !== located.requestId) return { found: true, valueConfirmed: false }

    located.element.focus()
    fillElementValue(located.element, value)
    triggerRipple({
      x: located.rect.left + located.rect.width / 2,
      y: located.rect.top + located.rect.height / 2,
    })

    await wait(FILL_CONFIRM_DELAY_MS)
    const valueConfirmed = readElementValue(located.element) === value
    return { found: true, valueConfirmed }
  }

  return {
    ripple,
    cursorPressed,
    isAnticipating,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    readRelatedStatus,
  }
}
