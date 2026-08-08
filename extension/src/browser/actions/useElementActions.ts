import { useRef, useState } from 'react'

import { CURSOR_GLIDE_DURATION_MS, wait } from '@/lib/timing'
import { fillElementValue, readElementValue } from '@/browser/actions/elementFiller'
import {
  findEmptyFillableFields,
  resolveElementByText,
  resolveFillableField,
} from '@/browser/actions/elementFinder'
import { generateRandomFieldValue } from '@/browser/actions/randomFieldValue'
import { readRelatedStatusText } from '@/verification/readRelatedStatusText'

const SCROLL_SETTLE_DELAY = 450
const HIGHLIGHT_DURATION = 2000
const CLICK_PRESS_DURATION = 150
const RIPPLE_DURATION = 500
const FILL_CONFIRM_DELAY_MS = 150
const PRONOUN_TARGETS = ['it', 'that', 'this']

function isPronounTarget(target: string): boolean {
  return PRONOUN_TARGETS.includes(target.trim().toLowerCase())
}

export type FillResult = { found: boolean; valueConfirmed: boolean }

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

  function resolveWithPronoun(
    target: string,
    findByQuery: (query: string) => HTMLElement | null,
  ): HTMLElement | null {
    const normalized = target.trim().toLowerCase()
    if (isPronounTarget(normalized)) return lastElement.current

    return findByQuery(target)
  }

  function resolveElement(target: string): HTMLElement | null {
    return resolveWithPronoun(target, resolveElementByText)
  }

  function resolveFillTarget(target: string): HTMLElement | null {
    return resolveWithPronoun(target, resolveFillableField)
  }

  async function readRelatedStatus(target: string): Promise<string | undefined> {
    const element = resolveElement(target)
    return element ? readRelatedStatusText(element) : undefined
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

  async function settleOnElement(
    element: HTMLElement,
    requestId: number,
  ): Promise<{ status: 'settled'; rect: DOMRect } | { status: 'stale' } | { status: 'not-found' }> {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    await wait(SCROLL_SETTLE_DELAY)

    if (latestRequest.current !== requestId) return { status: 'stale' }

    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { status: 'not-found' }

    return { status: 'settled', rect }
  }

  async function locateAndSettle(
    target: string,
    resolve: (target: string) => HTMLElement | null = resolveElement,
  ): Promise<LocateResult> {
    const requestId = ++latestRequest.current

    const element = resolve(target)
    if (!element) return { status: 'not-found' }

    const settled = await settleOnElement(element, requestId)
    if (settled.status !== 'settled') return settled

    lastElement.current = element
    return { status: 'found', requestId, element, rect: settled.rect }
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

  async function fillElement(target: string, value: string): Promise<FillResult> {
    const located = await locateAndSettle(target, resolveFillTarget)
    if (located.status === 'not-found') return { found: false, valueConfirmed: false }
    if (located.status === 'stale') return { found: true, valueConfirmed: false }

    revealLocated(located)
    await wait(CURSOR_GLIDE_DURATION_MS)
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

  async function autofillFields(): Promise<number> {
    const requestId = ++latestRequest.current
    const fields = findEmptyFillableFields()
    let filledCount = 0

    for (const element of fields) {
      if (latestRequest.current !== requestId) break

      const settled = await settleOnElement(element, requestId)
      if (settled.status === 'stale') break
      if (settled.status === 'not-found') continue

      moveTo(settled.rect.left + settled.rect.width / 2, settled.rect.top + settled.rect.height / 2)
      flashHighlight(settled.rect, requestId)
      await wait(CURSOR_GLIDE_DURATION_MS)
      if (latestRequest.current !== requestId) break

      element.focus()
      fillElementValue(element, generateRandomFieldValue(element))
      triggerRipple({
        x: settled.rect.left + settled.rect.width / 2,
        y: settled.rect.top + settled.rect.height / 2,
      })
      filledCount += 1
    }

    return filledCount
  }

  return {
    highlightRect,
    ripple,
    cursorPressed,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    autofillFields,
    readRelatedStatus,
  }
}
