import type { ExecutableAction } from '@/ai/buiAction'
import { describeFieldForValue, resolveByRef, toRef } from '@/browser/context/domTree'
import { isNativeCheckable } from '@/browser/dom'
import { readSlider } from '@/browser/dom/slider'
import type { BackendResult } from '@/lib/backendError'
import { wordsOf } from '@/lib/text'
import { generateFieldContent } from '@/services/decide'
import type { DecideResult } from '@/services/decide'
import { clamp } from '@/lib/geometry'
import { formSoFar } from './formValues'
import { isTextField, NO_TARGET } from './jevRules'

const MIN_VALUE_KEY_WORD = 3
const MAX_FIELD_TEXT = 300
const VALUE_KEY_STEM = 5

export type ValueSource = {
  userRequest: string
  userWords?: string
  values?: Record<string, string>
  progress?: string[]
}

function valueKeyStems(key: string): string[] {
  return wordsOf(key.replace(/([a-z])([A-Z])/g, '$1 $2'), MIN_VALUE_KEY_WORD).map((word) =>
    word.slice(0, VALUE_KEY_STEM),
  )
}

function matchingValue(values: Record<string, string> | undefined, hints: string[]): string | null {
  if (!values || hints.length === 0) return null
  const words = wordsOf(hints.join(' '))
  const matches = Object.entries(values).filter(([key]) => {
    const stems = valueKeyStems(key)
    return stems.length > 0 && stems.every((stem) => words.some((word) => word.startsWith(stem)))
  })
  return matches.length === 1 ? (matches[0]?.[1] ?? null) : null
}

function isNativeSelect(target: string | undefined): boolean {
  return !!target && resolveByRef(toRef(target)) instanceof HTMLSelectElement
}

const CHECKABLE_ROLES = new Set([
  'checkbox',
  'radio',
  'switch',
  'menuitemcheckbox',
  'menuitemradio',
])

function isCheckable(target: string | undefined): boolean {
  const element = target ? resolveByRef(toRef(target)) : null
  if (!element) return false
  return isNativeCheckable(element) || CHECKABLE_ROLES.has(element.getAttribute('role') ?? '')
}

function isSlider(target: string | undefined): boolean {
  const element = target ? resolveByRef(toRef(target)) : null
  return !!element && readSlider(element) !== null
}

type DecideAction = DecideResult['action']
type Correction = (action: DecideAction, target: string | undefined) => DecideAction | null

const ACTION_CORRECTIONS: Correction[] = [
  (action, target) =>
    (action === 'click' || action === 'fill') && isSlider(target) ? 'slide' : null,
  (action, target) =>
    (action === 'slide' || action === 'fill') && isCheckable(target) ? 'check' : null,
  (action, target) => (action === 'click' && isNativeSelect(target) ? 'fill' : null),
  (action, target) => (action === 'slide' && !isSlider(target) ? 'click' : null),
  (action, target) => (action === 'search' && isFieldTarget(target) ? 'fill' : null),
]

function effectiveAction(decision: DecideResult): DecideAction {
  for (const correct of ACTION_CORRECTIONS) {
    const corrected = correct(decision.action, decision.target)
    if (corrected) return corrected
  }
  return decision.action
}

function isFieldTarget(target: string | undefined): boolean {
  return !!target && target !== NO_TARGET && isTextField(target)
}

type BuiltAction = BackendResult<ExecutableAction | null>

function built(action: ExecutableAction | null): BuiltAction {
  return { ok: true, data: action }
}

async function buildFill(target: string, source: ValueSource): Promise<BuiltAction> {
  const { userRequest, userWords, values } = source
  const field = describeFieldForValue(toRef(target))
  const known = matchingValue(values, field.hints)
  if (known) return built({ type: 'fill', target, value: known })
  const formValues = formSoFar(resolveByRef(toRef(target)))
  const value = await generateFieldContent({
    goal: userRequest,
    userWords,
    fieldLabel: field.label.slice(0, MAX_FIELD_TEXT),
    placeholder: field.placeholder?.slice(0, MAX_FIELD_TEXT),
    fieldKind: field.kind,
    values,
    options: field.options?.map((option) => option.slice(0, MAX_FIELD_TEXT)),
    formValues: formValues.length > 0 ? formValues : undefined,
    progress: source.progress,
  })
  if (!value.ok) return value
  return built(value.data ? { type: 'fill', target, value: value.data } : null)
}

async function buildSlide(target: string, source: ValueSource): Promise<BuiltAction> {
  const { userRequest, userWords, values } = source
  const field = describeFieldForValue(toRef(target))
  const answer = await generateFieldContent({
    goal: userRequest,
    userWords,
    fieldLabel: field.label.slice(0, MAX_FIELD_TEXT),
    fieldKind: field.kind,
    values,
    range: field.range,
  })
  if (!answer.ok) return answer
  const value = Number(answer.data)
  if (!answer.data || !Number.isFinite(value)) return built(null)
  const to = field.range ? clamp(value, field.range.min, field.range.max) : value
  return built({ type: 'slide', target, to })
}

async function buildSearch(source: ValueSource): Promise<BuiltAction> {
  const { userRequest, userWords, values } = source
  const query = await generateFieldContent({
    goal: userRequest,
    userWords,
    fieldLabel: 'search query',
    values,
  })
  if (!query.ok) return query
  return built(query.data ? { type: 'search', query: query.data } : null)
}

const TARGET_ONLY_ACTIONS = ['point', 'scroll', 'click', 'check', 'uncheck'] as const
type TargetOnlyAction = (typeof TARGET_ONLY_ACTIONS)[number]

function isTargetOnly(action: string): action is TargetOnlyAction {
  return (TARGET_ONLY_ACTIONS as readonly string[]).includes(action)
}

function buildPress(decision: DecideResult): BuiltAction {
  const { target, key } = decision
  return built(target && key ? { type: 'press', target, key } : null)
}

export function buildJevAction(decision: DecideResult, source: ValueSource): Promise<BuiltAction> {
  const { target } = decision
  const action = effectiveAction(decision)
  if (isTargetOnly(action)) return Promise.resolve(built(target ? { type: action, target } : null))
  switch (action) {
    case 'fill':
      return target ? buildFill(target, source) : Promise.resolve(built(null))
    case 'press':
      return Promise.resolve(buildPress(decision))
    case 'search':
      return buildSearch(source)
    case 'back':
      return Promise.resolve(built({ type: 'back' }))
    case 'slide':
      return target ? buildSlide(target, source) : Promise.resolve(built(null))
    case 'done':
      return Promise.resolve(built(null))
  }
}
