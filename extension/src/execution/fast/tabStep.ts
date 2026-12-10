import { resolveActionTarget } from '@/browser/actions/actionTarget'
import { fillElementValue, holdsValue } from '@/browser/actions/elementFiller'
import { isPressKey, pressKey } from '@/browser/actions/keyPress'
import { editorShows, isRichEditor } from '@/browser/actions/richEditor'
import { isSecretField } from '@/browser/dom'
import { elementAtPoint } from '@/browser/context/domTree'
import { mainScroller } from '@/browser/dom/scroller'
import { diffTripwires, readTripwires } from '@/execution/outcome/tripwires'
import { wait } from '@/lib/timing'
import { parseCombo } from '@/services/trustedInput/keys'
import { movesBetweenFields } from '@/services/trustedInput/typing'
import type { KeyCombo } from '@/services/trustedInput/keys'
import type { ActKind, ActStep } from '@/types/api/models.generated'

import { REF_NOT_FOUND, observedChange } from './doneLog'
import { drawMark, fadeLooseMarks } from './drawMarks'
import { pasteRich, pasteTarget } from './pasteRich'
import type { PasteOutcome } from './pasteRich'
import { clickAt, dragBetween, dragEnds, glide, hoverOn, typeText } from './pointerSteps'
import type { PointerDeps } from './pointerSteps'
import {
  SEND_REFUSED,
  deepFocus,
  fieldName,
  isMessageBox,
  sendsMessage,
  typesNewLine,
} from './sendGuard'
import { scrollAmount } from './stepPlan'
import { targetOf } from './stepTarget'
import { showTargetRing } from './targetRing'
import { syntheticCombo, syntheticWheel } from './syntheticInput'
import { pressTrusted, trustedClicker, typeTrusted, wheelTrusted } from './trustedPage'

type TabStepDeps = PointerDeps & { pointAt: (ref: string) => Promise<void>; guardSends?: boolean }

type Runner = (step: ActStep, deps: TabStepDeps) => Promise<string>

const OBSERVE_MS = 350
const FILL_CONFIRM_MS = 150
const SCROLL_SETTLE_MS = 400
async function observe(element: HTMLElement | null, act: () => Promise<unknown>): Promise<string> {
  const before = readTripwires(element)
  await act()
  await wait(OBSERVE_MS)
  return observedChange(diffTripwires(before, readTripwires(element)))
}

async function point(step: ActStep, deps: TabStepDeps): Promise<string> {
  const target = targetOf(step, deps.shot)
  if (typeof target === 'string') return target
  if (target.ref) await deps.pointAt(target.ref)
  else await glide(target, deps)
  return 'ok'
}

async function click(step: ActStep, deps: TabStepDeps): Promise<string> {
  const target = targetOf(step, deps.shot)
  if (typeof target === 'string') return target
  const kind = { count: step.count ?? 1, right: step.right === true }
  const plain = kind.count === 1 && !kind.right
  if (!target.ref || !plain) {
    return observe(target.element, async () =>
      clickAt(await glide(target, deps), kind, deps.trusted),
    )
  }
  const ref = target.ref
  const clicker = trustedClicker()
  return observe(target.element, async () => {
    await deps.actions.onClickElement(ref, deps.trusted ? clicker.click : undefined)
    await clicker.settled()
  })
}

async function target(step: ActStep, deps: TabStepDeps): Promise<string> {
  const found = targetOf(step, deps.shot)
  if (typeof found === 'string') return found
  const at = await glide(found, deps)
  showTargetRing(at.element, at.point)
  return 'ok, waiting for the user to click it'
}

async function hover(step: ActStep, deps: TabStepDeps): Promise<string> {
  const target = targetOf(step, deps.shot)
  if (typeof target === 'string') return target
  return observe(target.element, () => hoverOn(target, deps))
}

async function drag(step: ActStep, deps: TabStepDeps): Promise<string> {
  const ends = dragEnds(step, deps.shot)
  if (typeof ends === 'string') return ends
  if (!step.ref) fadeLooseMarks()
  return observe(ends.from.element, () => dragBetween(ends.from, ends.to, deps))
}

function valueLanded(element: HTMLElement, value: string): boolean {
  return isRichEditor(element) ? editorShows(element, value) : holdsValue(element, value)
}

async function typeInto(ref: string, element: HTMLElement, value: string, deps: TabStepDeps) {
  const clicker = trustedClicker()
  await deps.actions.onClickElement(ref, clicker.click)
  await clicker.settled()
  element.focus({ preventScroll: true })
  const typed = await typeTrusted(value)
  await wait(FILL_CONFIRM_MS)
  if (typed && movesBetweenFields(value)) return 'typed, pressing Tab and Enter between fields'
  if (typed && valueLanded(element, value)) return 'value set'
  fillElementValue(element, value)
  await wait(FILL_CONFIRM_MS)
  return valueLanded(element, value) ? 'value set' : 'value did not stick'
}

async function fill(step: ActStep, deps: TabStepDeps): Promise<string> {
  const ref = step.ref ?? ''
  const element = resolveActionTarget(ref)
  if (!element) return REF_NOT_FOUND
  if (isSecretField(element)) return 'refused: secret field'
  const value = step.value ?? ''
  if (deps.guardSends && typesNewLine(value) && isMessageBox(element)) return SEND_REFUSED
  if (deps.trusted && !(element instanceof HTMLSelectElement)) {
    return typeInto(ref, element, value, deps)
  }
  const filled = await deps.actions.onFillElement(ref, value)
  return filled.valueConfirmed ? 'value set' : 'value did not stick'
}

function focusedElement(): HTMLElement {
  return document.activeElement instanceof HTMLElement ? document.activeElement : document.body
}

function pressSynthetic(element: HTMLElement, combo: KeyCombo) {
  if (combo.mask === 0 && isPressKey(combo.key.key)) pressKey(element, combo.key.key)
  else syntheticCombo(element, combo)
}

function sendRefused(combo: KeyCombo, deps: TabStepDeps): boolean {
  const field = deepFocus()
  return deps.guardSends === true && sendsMessage(combo) && field !== null && isMessageBox(field)
}

function focusLine(): string {
  const field = deepFocus()
  return field ? `, pressed in ${fieldName(field)}` : ''
}

async function press(step: ActStep, deps: TabStepDeps): Promise<string> {
  const name = step.key ?? step.value ?? ''
  const combo = parseCombo(name)
  if (!combo) return 'unknown key'
  const element = step.ref ? resolveActionTarget(step.ref) : null
  if (step.ref && !element) return REF_NOT_FOUND
  if (step.ref && element) {
    await deps.actions.onScrollToElement(step.ref)
    element.focus({ preventScroll: true })
  }
  if (sendRefused(combo, deps)) return SEND_REFUSED
  const where = step.ref ? '' : focusLine()
  const outcome = await observe(element, async () => {
    if (deps.trusted && (await pressTrusted(name))) return
    pressSynthetic(element ?? focusedElement(), combo)
  })
  return `${outcome}${where}`
}

async function scroll(step: ActStep, deps: TabStepDeps): Promise<string> {
  if (step.ref) return (await deps.actions.onScrollToElement(step.ref)) ? 'ok' : REF_NOT_FOUND
  const scroller = mainScroller()
  const before = scroller.scrollTop
  const dy = scrollAmount(step, window.innerHeight)
  scroller.scrollBy({ top: dy, behavior: 'smooth' })
  await wait(SCROLL_SETTLE_MS)
  const direction = dy > 0 ? 'down' : 'up'
  if (scroller.scrollTop !== before) return `ok, scrolled ${direction}`
  fadeLooseMarks()
  const scrolls = scroller.scrollHeight > scroller.clientHeight + 1
  return scrolls ? `could not scroll ${direction} any further` : wheelCanvas(dy, direction)
}

async function wheelCanvas(dy: number, direction: string): Promise<string> {
  const point = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  const under = elementAtPoint(point.x, point.y)
  if (!under || under === document.body || under === document.documentElement) {
    return `could not scroll ${direction} any further`
  }
  if (!(await wheelTrusted(point, dy))) syntheticWheel(under, point, dy)
  await wait(SCROLL_SETTLE_MS)
  return `ok, the page itself does not scroll, so I turned the mouse wheel ${direction} over it: check the screenshot to see if it moved`
}

async function focusField(ref: string, deps: TabStepDeps): Promise<string | null> {
  const element = resolveActionTarget(ref)
  if (!element) return REF_NOT_FOUND
  const clicker = trustedClicker()
  await deps.actions.onClickElement(ref, deps.trusted ? clicker.click : undefined)
  await clicker.settled()
  if (!element.contains(document.activeElement)) element.focus({ preventScroll: true })
  return element.contains(document.activeElement)
    ? null
    : `could not put the focus in ${ref}, nothing typed`
}

async function type(step: ActStep, deps: TabStepDeps): Promise<string> {
  const unfocused = step.ref ? await focusField(step.ref, deps) : null
  if (unfocused) return unfocused
  const guard = { trusted: deps.trusted, guardSends: deps.guardSends === true }
  return typeText(step.value ?? step.text ?? '', guard)
}

const PASTED: Record<PasteOutcome, string> = {
  handled: 'pasted, the page took it: check with a screenshot',
  inserted: 'pasted',
  ignored: 'the page did not take the paste',
}

async function paste(step: ActStep): Promise<string> {
  const element = step.ref ? resolveActionTarget(step.ref) : pasteTarget()
  if (step.ref && !element) return REF_NOT_FOUND
  if (!element) return 'nothing focused to paste into'
  if (isSecretField(element)) return 'refused: secret field'
  const outcome = PASTED[pasteRich(element, step.value ?? '')]
  await wait(FILL_CONFIRM_MS)
  return outcome
}

const RUNNERS: Partial<Record<ActKind, Runner>> = {
  point,
  click,
  hover,
  target,
  drag,
  fill,
  press,
  scroll,
  type,
  paste,
  draw: (step, deps) => drawMark(step, deps.shot),
}

export function runTabStep(step: ActStep, deps: TabStepDeps): Promise<string> {
  const runner = RUNNERS[step.kind]
  return runner ? runner(step, deps) : Promise.resolve('not a page step')
}
