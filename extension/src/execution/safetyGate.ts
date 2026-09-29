import {
  collapseWhitespace,
  getAccessibleText,
  getFieldLabel,
  isSecretField,
} from '@/browser/actions/elementFinder'
import type { BuiAction } from '@/ai/buiAction'

export type FinalVerb = 'send' | 'post' | 'save' | 'delete' | 'invite'

export type GateVerdict =
  | { kind: 'free' }
  | { kind: 'blocked'; label: string; reason: 'payment' | 'account' | 'secret-field' }
  | { kind: 'final'; label: string; verb: FinalVerb }

const PAYMENT_WORDS =
  /\b(pay|payment|buy|purchase|checkout|check out|place order|order now|upgrade|transfer|withdraw|donate)\b/i
const ACCOUNT_WORDS =
  /\b(delete (my |your )?account|close (my |your )?account|deactivate|change password|reset password|two[- ]factor|2fa|api keys?|log ?out|sign ?out|log ?off)\b/i
const FINAL_WORDS: [FinalVerb, RegExp][] = [
  ['send', /\bsend\b/i],
  ['post', /\bpublish\b/i],
  ['delete', /\b(delete|remove|trash|archive|discard)\b/i],
  ['invite', /\binvite\b/i],
  ['save', /\b(save|submit|confirm|book|schedule|approve|reject)\b/i],
]
const FINAL_WHEN_FILLED_WORDS: [FinalVerb, RegExp][] = [
  ['send', /\breply\b/i],
  ['post', /\b(post|comment|tweet)\b/i],
  ['invite', /\bshare\b/i],
  ['save', /\bcreate\b/i],
]
const EDITABLE_SELECTOR =
  'textarea, input[type="text"], input:not([type]), [contenteditable="true"]'
const COMPOSE_CONTAINER_SELECTOR = 'form, [role="dialog"], [role="alertdialog"], dialog'

function hasFilledEditable(element: HTMLElement): boolean {
  const container = element.closest(COMPOSE_CONTAINER_SELECTOR)
  if (!container) return false
  return Array.from(container.querySelectorAll<HTMLElement>(EDITABLE_SELECTOR)).some((field) => {
    const value =
      field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
        ? field.value
        : field.innerText
    return value.trim() !== ''
  })
}
const MAX_LABEL_CHARS = 60
const MAX_CONTROL_LABEL_CHARS = 40
const ITEM_SELECTOR =
  'input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"], [role="option"], [role="row"]'

const DRAFTING_WORDS = /\b(draft|drafting|write up|prepare|preparing)\b/i
const OUTCOME_WORDS: Record<FinalVerb, RegExp> = {
  send: /\bsend\b/i,
  post: /\b(post|publish)\b/i,
  save: /\b(save|submit|create)\b/i,
  delete: /\b(delete|remove|archive|trash)\b/i,
  invite: /\b(invite|share)\b/i,
}

export function confirmFinalAction(
  finalAction: FinalVerb | undefined,
  userWords: string | undefined,
): FinalVerb | undefined {
  if (!finalAction || !userWords) return finalAction
  if (DRAFTING_WORDS.test(userWords) && !OUTCOME_WORDS[finalAction].test(userWords))
    return undefined
  return finalAction
}

function labelOf(element: HTMLElement): string {
  const text = collapseWhitespace(
    getAccessibleText(element) ||
      element.getAttribute('title') ||
      element.getAttribute('value') ||
      '',
  )
  return text.length > MAX_LABEL_CHARS ? `${text.slice(0, MAX_LABEL_CHARS)}…` : text
}

function isFormSubmit(element: HTMLElement): boolean {
  const inForm = element.closest('form') !== null
  if (element instanceof HTMLButtonElement) return inForm && element.type === 'submit'
  return element instanceof HTMLInputElement && element.type === 'submit'
}

export function checkAction(action: BuiAction, element: HTMLElement | null): GateVerdict {
  if (!element) return { kind: 'free' }

  if (action.type === 'fill') {
    return isSecretField(element)
      ? { kind: 'blocked', label: getFieldLabel(element) || 'that field', reason: 'secret-field' }
      : { kind: 'free' }
  }
  if (action.type !== 'click') return { kind: 'free' }

  if (element.matches(ITEM_SELECTOR)) return { kind: 'free' }
  const label = labelOf(element)
  if (label.length > MAX_CONTROL_LABEL_CHARS) {
    return isFormSubmit(element)
      ? { kind: 'final', label: 'Submit', verb: 'save' }
      : { kind: 'free' }
  }
  if (PAYMENT_WORDS.test(label)) return { kind: 'blocked', label, reason: 'payment' }
  if (ACCOUNT_WORDS.test(label)) return { kind: 'blocked', label, reason: 'account' }
  for (const [verb, words] of FINAL_WORDS) {
    if (words.test(label)) return { kind: 'final', label, verb }
  }
  for (const [verb, words] of FINAL_WHEN_FILLED_WORDS) {
    if (words.test(label) && hasFilledEditable(element)) return { kind: 'final', label, verb }
  }
  if (isFormSubmit(element)) return { kind: 'final', label: label || 'Submit', verb: 'save' }
  return { kind: 'free' }
}
