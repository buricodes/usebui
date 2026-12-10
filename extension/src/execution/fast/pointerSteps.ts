import { dispatchHover, keepInThisTab } from '@/browser/actions/elementFiller'
import { elementAtPoint } from '@/browser/context/domTree'
import { isSecretField } from '@/browser/dom'
import type { ActionHandlers } from '@/browser/actions/actionHandlers'
import type { Point } from '@/lib/geometry'
import { wait } from '@/lib/timing'
import type { ShotSize } from '@/services/act/protocol'
import type { ActStep } from '@/types/api/models.generated'

import { dragPath } from './coords'
import {
  SEND_REFUSED,
  deepFocus,
  fieldName,
  isMessageBox,
  isTextField,
  typesNewLine,
} from './sendGuard'
import { refreshed, targetOf } from './stepTarget'
import type { StepTarget } from './stepTarget'
import { insertAtCaret, syntheticClick, syntheticDrag } from './syntheticInput'
import { clickPointTrusted, dragTrusted, insertTrusted, moveTrusted } from './trustedPage'
import type { ClickKind } from './trustedPage'

export type PointerDeps = {
  actions: ActionHandlers
  trace: (points: Point[], durationMs: number) => void
  trusted: boolean
  shot?: ShotSize
}

const GLIDE_MS = 450
const DRAG_STEPS = 15
const DRAG_MS = 300

export async function glide(target: StepTarget, deps: PointerDeps): Promise<StepTarget> {
  if (target.ref) {
    await deps.actions.onPointToElement(target.ref)
    return refreshed(target)
  }
  deps.trace([target.point], GLIDE_MS)
  await wait(GLIDE_MS)
  return target
}

function elementOf(target: StepTarget): HTMLElement | null {
  return target.element ?? elementAtPoint(target.point.x, target.point.y)
}

export async function clickAt(target: StepTarget, kind: ClickKind, trusted: boolean) {
  const element = elementOf(target)
  if (element) keepInThisTab(element)
  if (trusted && (await clickPointTrusted(target.point, kind))) return
  if (element) syntheticClick(element, target.point, kind.count, kind.right)
}

export async function hoverOn(target: StepTarget, deps: PointerDeps) {
  const at = await glide(target, deps)
  if (deps.trusted && (await moveTrusted(at.point))) return
  const element = elementOf(at)
  if (element) dispatchHover(element, at.point.x, at.point.y)
}

export function dragEnds(step: ActStep, shot: ShotSize | undefined) {
  const from = targetOf(step, shot)
  const to = targetOf({ ref: step.toRef, x: step.toX, y: step.toY }, shot)
  if (typeof from === 'string') return `start: ${from}`
  if (typeof to === 'string') return `end: ${to}`
  return { from, to }
}

export async function dragBetween(from: StepTarget, to: StepTarget, deps: PointerDeps) {
  const start = await glide(from, deps)
  const end = refreshed(to)
  deps.trace([start.point, ...dragPath(start.point, end.point, DRAG_STEPS)], DRAG_MS)
  if (deps.trusted && (await dragTrusted(start.point, end.point))) return
  const source = elementOf(start)
  const target = elementOf(end)
  if (source && target) syntheticDrag(source, target, start.point, end.point)
}

function focused(): HTMLElement | null {
  const element = document.activeElement
  return element instanceof HTMLElement && element !== document.body ? element : null
}

export type TypeGuard = { trusted: boolean; guardSends: boolean }

function typeRefusal(element: HTMLElement | null, text: string, guard: TypeGuard): string | null {
  if (!element) return 'nothing focused to type into, nothing typed'
  if (isSecretField(element)) return 'refused: secret field'
  return guard.guardSends && typesNewLine(text) && isMessageBox(element) ? SEND_REFUSED : null
}

function typedLine(field: HTMLElement): string {
  const where = fieldName(field)
  return isTextField(field)
    ? `typed into ${where}`
    : `typed with the focus on ${where}, which is not a text field: check where the text went`
}

export async function typeText(text: string, guard: TypeGuard): Promise<string> {
  const element = focused()
  const field = deepFocus()
  const refusal = typeRefusal(field, text, guard)
  if (refusal || !element || !field) return refusal ?? 'nothing focused to type into, nothing typed'
  if (guard.trusted && (await insertTrusted(text))) return typedLine(field)
  return insertAtCaret(element, text) ? typedLine(field) : 'could not type here'
}
