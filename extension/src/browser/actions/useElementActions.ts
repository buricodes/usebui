import { useRef, useState } from 'react'

import { CURSOR_ANTICIPATE_DURATION_MS, CURSOR_GLIDE_DURATION_MS, wait } from '@/lib/timing'
import { fillElementValue, readElementValue } from '@/browser/actions/elementFiller'
import {
  findEmptyFillableFields,
  resolveElementByText,
  resolveFillableField,
} from '@/browser/actions/elementFinder'
import { resolveByRef } from '@/browser/context'
import { generateRandomFieldValue } from '@/browser/actions/randomFieldValue'
import { readRelatedStatusText } from '@/verification/readRelatedStatusText'

const SCROLL_SETTLE_DELAY = 450
const HIGHLIGHT_DURATION = 2000
const CLICK_PRESS_DURATION = 150
const RIPPLE_DURATION = 500
const FILL_CONFIRM_DELAY_MS = 150
const PRONOUN_TARGETS = ['it', 'that', 'this']
const REF_TARGET_PATTERN = /^#\d+$/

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
  const [isAnticipating, setIsAnticipating] = useState(false)
  const latestRequest = useRef(0)
  const lastElement = useRef<HTMLElement | null>(null)

  // INFO: a brief beat before the cursor commits to moving or clicking — gives Bui's actions a
  // bit of "wind-up" instead of feeling instant/robotic. Purely a timing+visual layer on top of
  // the existing glide/press choreography, doesn't touch how movement itself works.
  async function anticipate() {
    setIsAnticipating(true)
    await wait(CURSOR_ANTICIPATE_DURATION_MS)
    setIsAnticipating(false)
  }

  function resolveWithPronoun(
    target: string,
    findByQuery: (query: string) => HTMLElement | null,
  ): HTMLElement | null {
    const trimmed = target.trim()
    if (REF_TARGET_PATTERN.test(trimmed)) return resolveByRef(trimmed) ?? findByQuery(target)

    const normalized = trimmed.toLowerCase()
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

  async function moveCursorTo(located: Extract<LocateResult, { status: 'found' }>) {
    await anticipate()
    if (latestRequest.current !== located.requestId) return

    moveTo(located.rect.left + located.rect.width / 2, located.rect.top + located.rect.height / 2)
  }

  async function revealLocated(located: Extract<LocateResult, { status: 'found' }>) {
    await moveCursorTo(located)
    if (latestRequest.current !== located.requestId) return

    flashHighlight(located.rect, located.requestId)
  }

  async function revealResult(located: LocateResult): Promise<boolean> {
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    await revealLocated(located)
    return true
  }

  async function pointToElement(target: string): Promise<boolean> {
    return revealResult(await locateAndSettle(target))
  }

  // INFO: highlight without moving the cursor there — extracted out of revealLocated so it can
  // stand alone as its own step, not just a side effect bundled into point/click/fill.
  async function highlightResult(located: LocateResult): Promise<boolean> {
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    flashHighlight(located.rect, located.requestId)
    return true
  }

  async function highlightElement(target: string): Promise<boolean> {
    return highlightResult(await locateAndSettle(target))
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

  async function clickResult(located: LocateResult, fireEvent: boolean): Promise<boolean> {
    if (located.status === 'not-found') return false
    if (located.status === 'stale') return true

    await revealLocated(located)
    await wait(CURSOR_GLIDE_DURATION_MS)
    if (latestRequest.current !== located.requestId) return true

    setCursorPressed(true)
    await wait(CLICK_PRESS_DURATION)
    setCursorPressed(false)
    if (latestRequest.current !== located.requestId) return true

    await anticipate()
    if (latestRequest.current !== located.requestId) return true

    if (fireEvent) located.element.click()
    triggerRipple({
      x: located.rect.left + located.rect.width / 2,
      y: located.rect.top + located.rect.height / 2,
    })
    return true
  }

  async function clickElement(target: string): Promise<boolean> {
    return clickResult(await locateAndSettle(target), true)
  }

  // INFO: teach mode's "click" step is a demo — cursor-click animation only, no real DOM event.
  async function demonstrateClick(target: string): Promise<boolean> {
    return clickResult(await locateAndSettle(target), false)
  }

  async function fillElement(target: string, value: string): Promise<FillResult> {
    const located = await locateAndSettle(target, resolveFillTarget)
    if (located.status === 'not-found') return { found: false, valueConfirmed: false }
    if (located.status === 'stale') return { found: true, valueConfirmed: false }

    await moveCursorTo(located)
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
    isAnticipating,
    pointToElement,
    highlightElement,
    scrollToElement,
    clickElement,
    demonstrateClick,
    fillElement,
    autofillFields,
    readRelatedStatus,
  }
}
