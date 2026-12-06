import { isVisible } from '@/browser/dom'

type PressKey = 'Enter' | 'Escape' | 'Tab' | 'ArrowDown' | 'ArrowUp' | 'ArrowLeft' | 'ArrowRight'

const KEY_CODES: Record<PressKey, number> = {
  Enter: 13,
  Escape: 27,
  Tab: 9,
  ArrowDown: 40,
  ArrowUp: 38,
  ArrowLeft: 37,
  ArrowRight: 39,
}
export function isPressKey(key: string): key is PressKey {
  return key in KEY_CODES
}

const TABBABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

function keyEvent(type: string, key: PressKey): KeyboardEvent {
  const event = new KeyboardEvent(type, {
    key,
    code: key,
    bubbles: true,
    cancelable: true,
    composed: true,
  })
  for (const name of ['keyCode', 'which']) {
    Object.defineProperty(event, name, { get: () => KEY_CODES[key] })
  }
  return event
}

function focusNext(from: HTMLElement) {
  const tabbable = Array.from(document.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)).filter(
    (element) => isVisible(element),
  )
  tabbable[tabbable.indexOf(from) + 1]?.focus()
}

function enterActivates(element: HTMLElement): HTMLElement | HTMLFormElement | null {
  if (element instanceof HTMLButtonElement || element instanceof HTMLAnchorElement) return element
  return element instanceof HTMLInputElement ? element.form : null
}

function runDefault(element: HTMLElement, key: PressKey) {
  if (key === 'Tab') focusNext(element)
  if (key !== 'Enter') return
  const activated = enterActivates(element)
  if (activated instanceof HTMLFormElement) activated.requestSubmit()
  else activated?.click()
}

export function pressKey(element: HTMLElement, key: PressKey) {
  element.focus({ preventScroll: true })
  const notHandled = element.dispatchEvent(keyEvent('keydown', key))
  if (key === 'Enter') element.dispatchEvent(keyEvent('keypress', key))
  element.dispatchEvent(keyEvent('keyup', key))
  if (notHandled) runDefault(element, key)
}
