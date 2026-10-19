import { readElementValue } from '@/browser/actions/elementFiller'
import { FILLABLE_SELECTOR, fieldCaption, isSecretField, isVisible } from '@/browser/dom'
import type { FormValue } from '@/types/api/models.generated'

export const FORM_SCOPE = 'form, [role="form"], dialog, [role="dialog"]'
const FIELD_SELECTOR = `${FILLABLE_SELECTOR}, select`
const MAX_SCOPE_LEVELS = 6
const MIN_FIELDS_FOR_FORM = 3
const MAX_FORM_VALUES = 20
const MAX_VALUE_CHARS = 80
const MAX_LABEL_CHARS = 200

function visibleFields(scope: Element): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(FIELD_SELECTOR)).filter((field) =>
    isVisible(field),
  )
}

export function formAround(element: HTMLElement): Element | null {
  const form = element.closest(FORM_SCOPE)
  if (form) return form
  let scope = element.parentElement
  for (let level = 0; scope && level < MAX_SCOPE_LEVELS; level++) {
    if (visibleFields(scope).length >= MIN_FIELDS_FOR_FORM) return scope
    scope = scope.parentElement
  }
  return null
}

function shownValue(field: HTMLElement): string {
  if (field instanceof HTMLSelectElement) {
    return field.value === '' ? '' : (field.selectedOptions[0]?.text.trim() ?? '')
  }
  return readElementValue(field).trim()
}

export function formSoFar(element: HTMLElement | null): FormValue[] {
  const scope = element ? formAround(element) : null
  if (!scope) return []
  return visibleFields(scope)
    .filter((field) => field !== element && !isSecretField(field))
    .map((field) => ({ label: fieldCaption(field), value: shownValue(field) }))
    .filter(({ label, value }) => label !== '' && value !== '')
    .map(({ label, value }) => ({
      label: label.slice(0, MAX_LABEL_CHARS),
      value: value.slice(0, MAX_VALUE_CHARS),
    }))
    .slice(0, MAX_FORM_VALUES)
}
