import { useRef, useState } from 'react'

import { centreOf, isFullyOnScreen } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'
import { CURSOR_ANTICIPATE_DURATION_MS, wait } from '@/lib/timing'
import { dispatchHover, fillElementValue, holdsValue } from '@/browser/actions/elementFiller'
import { pressKey } from '@/browser/actions/keyPress'
import { editorShows, isRichEditor, replaceEditorText } from '@/browser/actions/richEditor'
import { isQuickPace } from '@/lib/pace'
import { revealOnHover, visibleStandIn } from '@/browser/actions/reveal'
import { clickUntilToggled } from '@/browser/actions/toggle'
import { moveSlider, sliderHolds } from '@/browser/actions/slider'
import { resolveByRef } from '@/browser/context'
import { toRef } from '@/browser/context/domTree'
import type { PressKey } from '@/types/api/models.generated'
import type { TrustedInputResult } from '@/services/trustedInput/protocol'
import { readRelatedStatusText } from '@/verification/readRelatedStatusText'
import { isPanelUiTarget, panelUiElement } from '@/workspace/panelPartElement'

const MAX_SCROLL_SETTLE_MS = 450
const SCROLL_POLL_MS = 50
const CLICK_PRESS_DURATION = 80
const RIPPLE_DURATION = 500
const FILL_CONFIRM_DELAY_MS = 100
const EDITOR_CONFIRM_DELAY_MS = 400
const REF_TARGET_PATTERN = /^#?\d+$/

function resolveTarget(target: string): HTMLElement | null {
  const trimmed = target.trim()
  if (isPanelUiTarget(trimmed)) return panelUiElement(trimmed)
  return REF_TARGET_PATTERN.test(trimmed) ? resolveByRef(toRef(trimmed)) : null
}

function resolveActionTarget(target: string): HTMLElement | null {
  const element = resolveTarget(target)
  return element ? visibleStandIn(element) : null
}

export type FillResult = {
  found: boolean
  valueConfirmed: boolean
  trustedInput?: TrustedInputResult
}

type LocateResult =
  | { status: 'found'; requestId: number; element: HTMLElement; rect: DOMRect }
  | { status: 'stale' }
  | { status: 'not-found' }

type FoundElement = Extract<LocateResult, { status: 'found' }>

async function waitForScrollToStop(element: HTMLElement) {
  let last = element.getBoundingClientRect().top
  for (let waited = 0; waited < MAX_SCROLL_SETTLE_MS; waited += SCROLL_POLL_MS) {
    await wait(SCROLL_POLL_MS)
    const top = element.getBoundingClientRect().top
    if (Math.abs(top - last) < 1) return
    last = top
  }
}

async function bringOnScreen(element: HTMLElement) {
  if (isFullyOnScreen(element.getBoundingClientRect())) return
  const quick = isQuickPace()
  element.scrollIntoView({ behavior: quick ? 'instant' : 'smooth', block: 'center' })
  if (!quick) await waitForScrollToStop(element)
}

async function holdFor(set: (on: boolean) => void, ms: number) {
  set(true)
  await wait(ms)
  set(false)
}

function fillConfirmDelay(replacedEditor: boolean): number {
  if (replacedEditor) return EDITOR_CONFIRM_DELAY_MS
  return isQuickPace() ? 0 : FILL_CONFIRM_DELAY_MS
}

export function useElementActions(moveTo: (x: number, y: number) => number) {
  const [ripple, setRipple] = useState<Point | null>(null)
  const [cursorPressed, setCursorPressed] = useState(false)
  const [isAnticipating, setIsAnticipating] = useState(false)
  const latestRequest = useRef(0)

  const anticipate = () => holdFor(setIsAnticipating, CURSOR_ANTICIPATE_DURATION_MS)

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
    await bringOnScreen(element)

    if (latestRequest.current !== requestId) return { status: 'stale' }
    if (!(await revealOnHover(element))) return { status: 'not-found' }
    if (latestRequest.current !== requestId) return { status: 'stale' }

    const rect = element.getBoundingClientRect()

    return { status: 'settled', rect }
  }

  async function locateAndSettle(target: string): Promise<LocateResult> {
    const requestId = ++latestRequest.current

    const element = resolveActionTarget(target)
    if (!element) return { status: 'not-found' }

    const settled = await settleOnElement(element, requestId)
    if (settled.status !== 'settled') return settled

    return { status: 'found', requestId, element, rect: settled.rect }
  }

  async function moveCursorTo(located: FoundElement): Promise<number> {
    if (!isQuickPace()) await anticipate()
    if (latestRequest.current !== located.requestId) return 0
    const point = centreOf(located.rect)
    const glideMs = moveTo(point.x, point.y)
    return isQuickPace() ? 0 : glideMs
  }

  async function pointToElement(target: string): Promise<boolean> {
    const located = await locateAndSettle(target)
    if (located.status !== 'found') return located.status === 'stale'
    await wait(await moveCursorTo(located))
    if (latestRequest.current !== located.requestId) return true
    const point = centreOf(located.element.getBoundingClientRect())
    dispatchHover(located.element, point.x, point.y)
    return true
  }

  async function scrollToElement(target: string): Promise<boolean> {
    const located = await locateAndSettle(target)
    return located.status !== 'not-found'
  }

  async function pressOn(located: FoundElement): Promise<boolean> {
    await wait(await moveCursorTo(located))
    if (latestRequest.current !== located.requestId) return false
    if (!isQuickPace()) await holdFor(setCursorPressed, CLICK_PRESS_DURATION)
    return latestRequest.current === located.requestId
  }

  async function clickElement(target: string): Promise<boolean> {
    const located = await locateAndSettle(target)
    if (located.status !== 'found') return located.status === 'stale'
    if (!(await pressOn(located))) return true
    triggerRipple(centreOf(located.rect))
    await clickUntilToggled(located.element)
    return true
  }

  async function approachField(target: string): Promise<FoundElement | FillResult> {
    const located = await locateAndSettle(target)
    if (located.status !== 'found') {
      return { found: located.status === 'stale', valueConfirmed: false }
    }
    return (await pressOn(located)) ? located : { found: true, valueConfirmed: false }
  }

  async function fillElement(target: string, value: string): Promise<FillResult> {
    const ready = await approachField(target)
    if (!('element' in ready)) return ready
    const { element } = ready
    element.focus()
    const trustedInput = isRichEditor(element) ? await replaceEditorText(element, value) : undefined
    const replaced = trustedInput === 'done'
    if (!replaced) fillElementValue(element, value)
    triggerRipple(centreOf(ready.rect))
    await wait(fillConfirmDelay(replaced))
    const valueConfirmed = replaced ? editorShows(element, value) : holdsValue(element, value)
    return { found: true, valueConfirmed, trustedInput }
  }

  async function slideElement(target: string, value: number): Promise<FillResult> {
    const ready = await approachField(target)
    if (!('element' in ready)) return ready
    const trustedInput = await moveSlider(ready.element, value)
    await wait(FILL_CONFIRM_DELAY_MS)
    return { found: true, valueConfirmed: sliderHolds(ready.element, value), trustedInput }
  }

  async function pressKeyOn(target: string, key: PressKey): Promise<boolean> {
    const located = await locateAndSettle(target)
    if (located.status !== 'found') return located.status === 'stale'
    await wait(await moveCursorTo(located))
    if (latestRequest.current === located.requestId) pressKey(located.element, key)
    return true
  }

  return {
    ripple,
    cursorPressed,
    isAnticipating,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    pressKeyOn,
    slideElement,
    readRelatedStatus,
  }
}
