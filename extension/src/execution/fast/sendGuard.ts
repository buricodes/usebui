import { getFieldLabel } from '@/browser/dom/fields'
import { truncate } from '@/lib/text'
import { MODIFIER_BITS } from '@/services/trustedInput/keys'
import type { KeyCombo } from '@/services/trustedInput/keys'

const MESSAGE_BOX = /\b(message|reply|chat|comment|post)\b/i
const NAME_CHARS = 60
const NOT_TYPED_INPUTS = [
  'button',
  'submit',
  'reset',
  'checkbox',
  'radio',
  'file',
  'image',
  'range',
  'color',
]

export const SEND_REFUSED =
  "refused: Enter in this message box would send it. Nothing was typed or sent. Never press Enter in a message box; to send after the user's yes, click its Send button"

function innerFocus(frame: HTMLIFrameElement): HTMLElement | null {
  try {
    const inner = frame.contentDocument?.activeElement
    return inner && inner.tagName !== 'BODY' ? (inner as HTMLElement) : null
  } catch {
    return null
  }
}

export function deepFocus(): HTMLElement | null {
  let element = document.activeElement as HTMLElement | null
  while (element?.tagName === 'IFRAME') {
    const inner = innerFocus(element as HTMLIFrameElement)
    if (!inner) return element
    element = inner
  }
  return element && element.tagName !== 'BODY' ? element : null
}

function boxOf(element: HTMLElement): HTMLElement {
  return element.closest<HTMLElement>('[role="textbox"]') ?? element
}

export function isTextField(element: HTMLElement): boolean {
  if (element.tagName === 'IFRAME' || element.tagName === 'TEXTAREA') return true
  if (element.tagName === 'INPUT') {
    return !NOT_TYPED_INPUTS.includes((element as HTMLInputElement).type)
  }
  return element.isContentEditable || element.getAttribute('contenteditable') === 'true'
}

export function isMessageBox(element: HTMLElement): boolean {
  if (element.tagName === 'INPUT' || element.tagName === 'IFRAME') return false
  return isTextField(element) && MESSAGE_BOX.test(getFieldLabel(boxOf(element)))
}

export function fieldName(element: HTMLElement): string {
  const box = boxOf(element)
  const kind = box.getAttribute('role') ?? box.tagName.toLowerCase()
  const label = truncate(getFieldLabel(box), NAME_CHARS)
  return label ? `${kind} "${label}"` : kind
}

export function sendsMessage(combo: KeyCombo): boolean {
  return combo.key.key === 'Enter' && combo.mask !== MODIFIER_BITS.Shift
}

export function typesNewLine(text: string): boolean {
  return /[\r\n]/.test(text)
}
