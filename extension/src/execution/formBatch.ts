import { fillElementValue, holdsValue, readElementValue } from '@/browser/actions/elementFiller'
import { clickUntilToggled } from '@/browser/actions/toggle'
import { describeFieldForValue, refForElement, resolveByRef } from '@/browser/context/domTree'
import { FILLABLE_SELECTOR, getFieldLabel, isSecretField, isVisible } from '@/browser/dom'
import { requestFillPlan } from '@/services/decide'
import type { FillPlanField } from '@/types/api/models.generated'

import type { ValueSource } from './buildJevAction'
import { FORM_SCOPE, formSoFar } from './formValues'

const MAX_BATCH_FIELDS = 12
const MAX_SCOPE_LEVELS = 6
const MIN_FIELDS_IN_SCOPE = 2
const FIELD_SELECTOR = `${FILLABLE_SELECTOR}, select, input[type="checkbox"], input[type="radio"]`
const MAX_STATUS_CHARS = 120
export const TICK = 'tick'

type FormEntry =
  | { kind: 'text'; element: HTMLElement }
  | { kind: 'checkbox'; element: HTMLInputElement }
  | { kind: 'choice'; element: HTMLInputElement; group: HTMLInputElement[] }

export type PlannedFill = { ref: string; value: string; entry: FormEntry }

function isOpen(field: HTMLElement): boolean {
  if (field.getAttribute('aria-disabled') === 'true' || field.hasAttribute('readonly')) return false
  return !(field as HTMLInputElement).disabled
}

function isEmpty(field: HTMLElement): boolean {
  if (field instanceof HTMLSelectElement) return field.value === ''
  return readElementValue(field).trim() === ''
}

function isToggle(field: HTMLElement, type: 'checkbox' | 'radio'): field is HTMLInputElement {
  return field instanceof HTMLInputElement && field.type === type
}

function radioGroup(radio: HTMLInputElement, scope: Element): HTMLInputElement[] {
  if (!radio.name) return [radio]
  return Array.from(scope.querySelectorAll<HTMLInputElement>('input[type="radio"]')).filter(
    (other) => other.name === radio.name,
  )
}

function entryFor(field: HTMLElement, scope: Element, seen: Set<HTMLElement>): FormEntry | null {
  if (seen.has(field) || !isOpen(field) || !isVisible(field) || isSecretField(field)) return null
  if (isToggle(field, 'radio')) {
    const group = radioGroup(field, scope)
    group.forEach((radio) => seen.add(radio))
    return group.some((radio) => radio.checked) ? null : { kind: 'choice', element: field, group }
  }
  if (isToggle(field, 'checkbox'))
    return field.checked ? null : { kind: 'checkbox', element: field }
  return isEmpty(field) ? { kind: 'text', element: field } : null
}

function entriesIn(scope: Element, skip?: HTMLElement): FormEntry[] {
  const seen = new Set<HTMLElement>(skip ? [skip] : [])
  const entries: FormEntry[] = []
  for (const field of scope.querySelectorAll<HTMLElement>(FIELD_SELECTOR)) {
    const entry = entryFor(field, scope, seen)
    if (entry) entries.push(entry)
  }
  return entries.slice(0, MAX_BATCH_FIELDS)
}

function scopeAround(acted: HTMLElement): Element | null {
  const form = acted.closest(FORM_SCOPE)
  if (form) return form
  let scope = acted.parentElement
  for (let level = 0; scope && level < MAX_SCOPE_LEVELS; level++) {
    if (entriesIn(scope, acted).length >= MIN_FIELDS_IN_SCOPE) return scope
    scope = scope.parentElement
  }
  return null
}

function biggestForm(): Element | null {
  const forms = [...document.querySelectorAll(FORM_SCOPE), document.body]
  let best: Element | null = null
  let most = MIN_FIELDS_IN_SCOPE - 1
  for (const form of forms) {
    const count = entriesIn(form).length
    if (count > most) [best, most] = [form, count]
  }
  return best
}

export function emptyFieldsNear(acted: HTMLElement): HTMLElement[] {
  const scope = scopeAround(acted)
  return scope ? entriesIn(scope, acted).map((entry) => entry.element) : []
}

function groupLabel(radio: HTMLInputElement): string {
  const legend = radio.closest('fieldset')?.querySelector('legend')?.textContent?.trim()
  const group = radio.closest('[role="radiogroup"]')?.getAttribute('aria-label')
  return legend || group || radio.name || 'choice'
}

function isRequired(field: HTMLElement): boolean {
  return (field as HTMLInputElement).required || field.getAttribute('aria-required') === 'true'
}

const MAX_PLAN_TEXT = 300
const MAX_OPTION_CHARS = 200

function short(text: string | undefined): string | undefined {
  return text === undefined ? undefined : text.slice(0, MAX_PLAN_TEXT)
}

function shortOptions(options: string[] | undefined): string[] | undefined {
  return options?.map((option) => option.slice(0, MAX_OPTION_CHARS))
}

function describeForPlan(entry: FormEntry): FillPlanField {
  const ref = refForElement(entry.element)
  const required = isRequired(entry.element) || undefined
  if (entry.kind === 'checkbox') {
    return {
      ref,
      label: short(getFieldLabel(entry.element)) ?? '',
      kind: 'checkbox',
      options: [TICK],
      required,
    }
  }
  if (entry.kind === 'choice') {
    const options = shortOptions(entry.group.map((radio) => getFieldLabel(radio)))
    return { ref, label: short(groupLabel(entry.element)) ?? '', kind: 'choice', options, required }
  }
  const { label, placeholder, kind, options } = describeFieldForValue(ref)
  return {
    ref,
    label: short(label) ?? '',
    placeholder: short(placeholder),
    kind,
    options: shortOptions(options),
    required,
  }
}

async function planEntries(
  entries: FormEntry[],
  source: ValueSource,
  offered: Set<HTMLElement>,
): Promise<PlannedFill[]> {
  const known = entries[0] ? formSoFar(entries[0].element) : []
  const fresh = entries.filter((entry) => !offered.has(entry.element))
  if (fresh.length === 0) return []
  fresh.forEach((entry) => offered.add(entry.element))
  const byRef = new Map(fresh.map((entry) => [refForElement(entry.element), entry]))
  const plan = await requestFillPlan({
    goal: source.userRequest,
    userWords: source.userWords,
    values: source.values,
    fields: fresh.map(describeForPlan),
    formValues: known.length > 0 ? known : undefined,
    progress: source.progress,
  })
  if (!plan.ok) return []
  return plan.data.flatMap(({ ref, value }) => {
    const entry = byRef.get(ref)
    return entry ? [{ ref, value, entry }] : []
  })
}

export function planRestOfForm(
  acted: HTMLElement,
  source: ValueSource,
  offered: Set<HTMLElement>,
): Promise<PlannedFill[]> {
  const scope = scopeAround(acted)
  return scope ? planEntries(entriesIn(scope, acted), source, offered) : Promise.resolve([])
}

export function planWholeForm(
  source: ValueSource,
  offered: Set<HTMLElement>,
): Promise<PlannedFill[]> {
  const form = biggestForm()
  return form ? planEntries(entriesIn(form), source, offered) : Promise.resolve([])
}

function chosenRadio(fill: PlannedFill): HTMLInputElement | undefined {
  if (fill.entry.kind !== 'choice') return undefined
  return fill.entry.group.find((radio) => getFieldLabel(radio) === fill.value)
}

export async function applyFills(fills: PlannedFill[]): Promise<void> {
  for (const fill of fills) {
    if (fill.entry.kind === 'text') fillElementValue(fill.entry.element, fill.value)
  }
  for (const fill of fills) {
    const toggle = fill.entry.kind === 'checkbox' ? fill.entry.element : chosenRadio(fill)
    if (toggle?.isConnected && !toggle.checked) await clickUntilToggled(toggle)
  }
}

function problemText(field: HTMLElement): string {
  const describedBy = (field.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? document.getElementById(id)?.textContent?.trim() : ''))
    .filter(Boolean)
    .join(' ')
  const native = (field as HTMLInputElement).validationMessage ?? ''
  return (describedBy || native).slice(0, MAX_STATUS_CHARS)
}

function looksInvalid(field: HTMLElement): boolean {
  if (field.getAttribute('aria-invalid') === 'true') return true
  const input = field as HTMLInputElement
  return input.willValidate === true && input.validity?.valid === false
}

function toggleStatus(fill: PlannedFill, label: string): string {
  if (fill.entry.kind === 'checkbox') {
    return fill.entry.element.checked
      ? `Also ticked "${label}"`
      : `Tried to tick "${label}": it did not stay ticked`
  }
  return chosenRadio(fill)?.checked
    ? `Also chose "${fill.value}" for "${label}"`
    : `Tried to choose "${fill.value}" for "${label}": it did not stay chosen`
}

function fillStatus(fill: PlannedFill): string {
  const field = resolveByRef(fill.ref)
  const label = field ? describeForPlan(fill.entry).label : fill.ref
  if (!field) return `Also filled "${label}": the field is gone`
  if (fill.entry.kind !== 'text') return toggleStatus(fill, label)
  if (!holdsValue(field, fill.value)) return `Also filled "${label}": the value did not stay`
  if (!looksInvalid(field)) return `Also filled "${label}" with "${fill.value}"`
  const problem = problemText(field)
  return `Also filled "${label}": the page marks it as wrong${problem ? `, "${problem}"` : ''}`
}

export function describeBatchResult(fills: PlannedFill[]): string[] {
  return fills.map(fillStatus)
}
