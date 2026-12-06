import { collapseWhitespace, labelledByText } from './text'
import { isVisible } from './visibility'

export const FILLABLE_SELECTOR = [
  'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="range"]):not([type="file"]):not([type="color"])',
  'textarea',
  '[contenteditable="true"]',
].join(', ')

const TEXT_HOLDING_FIELDS = 'select, textarea'
const MAX_NEARBY_LABEL_CHARS = 60
const MAX_NEARBY_LABEL_DEPTH = 8
const SECRET_AUTOCOMPLETE = /\b(current-password|new-password|one-time-code|cc-[a-z-]+)\b/i
const SECRET_LABEL = /\b(password|passcode|card number|cvv|cvc|security code|expiry|iban)\b/i

function labelTextOf(label: HTMLElement): string {
  if (!label.querySelector(TEXT_HOLDING_FIELDS)) return collapseWhitespace(label.innerText ?? '')
  const copy = label.cloneNode(true) as HTMLElement
  copy.querySelectorAll(TEXT_HOLDING_FIELDS).forEach((field) => field.remove())
  return collapseWhitespace(copy.textContent ?? '')
}

function holdsSeveralVisibleFields(container: HTMLElement): boolean {
  let count = 0
  for (const field of container.querySelectorAll<HTMLElement>(FILLABLE_SELECTOR)) {
    if (isVisible(field) && ++count > 1) return true
  }
  return false
}

function precedingLabelText(element: HTMLElement): string {
  let node: HTMLElement = element
  for (let depth = 0; depth < MAX_NEARBY_LABEL_DEPTH; depth++) {
    const sibling = node.previousElementSibling
    if (sibling instanceof HTMLElement && !sibling.querySelector(FILLABLE_SELECTOR)) {
      const text = collapseWhitespace(sibling.innerText ?? '')
      if (text && text.length <= MAX_NEARBY_LABEL_CHARS) return text
    }
    const parent = node.parentElement
    if (!parent || holdsSeveralVisibleFields(parent)) break
    node = parent
  }
  return ''
}

export function getFieldLabel(element: HTMLElement): string {
  const ariaLabel = element.getAttribute('aria-label')
  if (ariaLabel) return ariaLabel.trim()

  const labelledBy = labelledByText(element)
  if (labelledBy) return labelledBy

  const id = element.getAttribute('id')
  if (id) {
    const associatedLabel = document.querySelector<HTMLElement>(`label[for="${CSS.escape(id)}"]`)
    if (associatedLabel?.innerText?.trim()) return collapseWhitespace(associatedLabel.innerText)
  }

  const wrappingLabel = element.closest<HTMLElement>('label')
  const wrappingText = wrappingLabel && labelTextOf(wrappingLabel)
  if (wrappingText) return wrappingText

  if (wrappingLabel?.parentElement?.innerText?.trim()) {
    return collapseWhitespace(wrappingLabel.parentElement.innerText)
  }

  return (
    element.getAttribute('placeholder') ||
    (element.matches(FILLABLE_SELECTOR) ? precedingLabelText(element) : '') ||
    element.getAttribute('name') ||
    ''
  )
}

export function fieldCaption(element: HTMLElement): string {
  const label = getFieldLabel(element)
  const placeholder = element.getAttribute('placeholder')
  if (!placeholder || label !== placeholder || !element.matches(FILLABLE_SELECTOR)) return label
  return precedingLabelText(element) || label
}

export function fieldLabelHints(element: HTMLElement): string[] {
  const hints = new Set([
    getFieldLabel(element),
    element.getAttribute('aria-label') ?? '',
    element.getAttribute('placeholder') ?? '',
    element.getAttribute('name') ?? '',
    element.matches(FILLABLE_SELECTOR) ? precedingLabelText(element) : '',
  ])
  hints.delete('')
  return Array.from(hints)
}

export function isSecretField(
  element: HTMLElement,
  label: string = getFieldLabel(element),
): boolean {
  if (element instanceof HTMLInputElement && element.type === 'password') return true
  if (SECRET_AUTOCOMPLETE.test(element.getAttribute('autocomplete') ?? '')) return true
  return SECRET_LABEL.test(label || element.getAttribute('placeholder') || '')
}

const EDITABLE_SELECTOR = 'input, textarea, select, [role="textbox"]'

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.closest(EDITABLE_SELECTOR) !== null
}
