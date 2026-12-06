import { resolveActionTarget } from '@/browser/actions/actionTarget'
import { fillElementValue, holdsValue } from '@/browser/actions/elementFiller'
import { isPressKey, pressKey } from '@/browser/actions/keyPress'
import { editorShows, isRichEditor } from '@/browser/actions/richEditor'
import { isSecretField } from '@/browser/dom'
import { mainScroller } from '@/browser/dom/scroller'
import { diffTripwires, readTripwires } from '@/execution/outcome/tripwires'
import { wait } from '@/lib/timing'
import { parseCombo } from '@/services/trustedInput/keys'
import type { KeyCombo } from '@/services/trustedInput/keys'
import type { ActKind, ActStep } from '@/types/api/models.generated'

import { REF_NOT_FOUND, observedChange } from './doneLog'
import { drawMark } from './drawMarks'
import { clickAt, dragBetween, dragEnds, glide, hoverOn, typeText } from './pointerSteps'
import type { PointerDeps } from './pointerSteps'
import { scrollAmount } from './stepPlan'
import { targetOf } from './stepTarget'
import { showTargetRing } from './targetRing'
import { syntheticCombo } from './syntheticInput'
import { pressTrusted, trustedClicker, typeTrusted } from './trustedPage'

type TabStepDeps = PointerDeps & { pointAt: (ref: string) => Promise<void> }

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
  return observe(element, async () => {
    if (deps.trusted && (await pressTrusted(name))) return
    pressSynthetic(element ?? focusedElement(), combo)
  })
}

async function scroll(step: ActStep, deps: TabStepDeps): Promise<string> {
  if (step.ref) return (await deps.actions.onScrollToElement(step.ref)) ? 'ok' : REF_NOT_FOUND
  const scroller = mainScroller()
  const before = scroller.scrollTop
  const dy = scrollAmount(step, window.innerHeight)
  scroller.scrollBy({ top: dy, behavior: 'smooth' })
  await wait(SCROLL_SETTLE_MS)
  const direction = dy > 0 ? 'down' : 'up'
  if (scroller.scrollTop === before) return `could not scroll ${direction} any further`
  return `ok, scrolled ${direction}`
}

async function type(step: ActStep, deps: TabStepDeps): Promise<string> {
  return typeText(step.value ?? step.text ?? '', deps.trusted)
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
  draw: (step, deps) => drawMark(step, deps.shot),
}

export function runTabStep(step: ActStep, deps: TabStepDeps): Promise<string> {
  const runner = RUNNERS[step.kind]
  return runner ? runner(step, deps) : Promise.resolve('not a page step')
}
