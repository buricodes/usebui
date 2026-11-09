import {
  collapseWhitespace,
  FILLABLE_SELECTOR,
  getAccessibleText,
  getFieldLabel,
  isSecretField,
  readFieldText,
} from '@/browser/dom'
import type { BuiAction } from '@/ai/buiAction'
import { enterActivates } from '@/browser/actions/keyPress'
import { FINAL_VERBS } from '@/ai/turnAction'
import type { FinalVerb } from '@/ai/turnAction'
import { truncate } from '@/lib/text'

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
const COMPOSE_CONTAINER_SELECTOR = 'form, [role="dialog"], [role="alertdialog"], dialog'

const TYPED_FIELD_SELECTOR = `${FILLABLE_SELECTOR}, [contenteditable]:not([contenteditable="false"])`
const OPENER_VERBS = new Set<FinalVerb>(['send', 'post', 'invite'])
const OPENING_OUTCOMES = new Set(['dialog_opens', 'menu_opens'])

function hasTypedText(scope: ParentNode): boolean {
  return Array.from(scope.querySelectorAll<HTMLElement>(TYPED_FIELD_SELECTOR)).some(
    (field) => readFieldText(field).trim() !== '',
  )
}

function hasFilledEditable(element: HTMLElement): boolean {
  const container = element.closest(COMPOSE_CONTAINER_SELECTOR)
  return !!container && hasTypedText(container)
}

function opensPopup(element: HTMLElement): boolean {
  const popup = element.getAttribute('aria-haspopup')
  return (popup !== null && popup !== 'false') || element.getAttribute('aria-expanded') === 'false'
}

function opensForm(element: HTMLElement, verb: FinalVerb, expected?: string): boolean {
  if (verb === 'delete') return false
  if (opensPopup(element)) return true
  return (
    OPENER_VERBS.has(verb) &&
    OPENING_OUTCOMES.has(expected ?? '') &&
    !element.closest(COMPOSE_CONTAINER_SELECTOR) &&
    !hasTypedText(element.ownerDocument)
  )
}
const MAX_LABEL_CHARS = 60
const MAX_CONTROL_LABEL_CHARS = 40
const ITEM_SELECTOR =
  'input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"], [role="option"], [role="row"]'

const DRAFTING_WORDS =
  /\b(draft|drafting|write up|prepare|preparing|(don'?t|do not) (send|save|submit|post|invite)|i'?ll (send|save|submit|post|do) (it|that|this) myself)\b/i
const OUTCOME_WORDS: Record<FinalVerb, RegExp> = {
  send: /\bsend\b/i,
  post: /\b(post|publish)\b/i,
  save: /\b(save|submit|create)\b/i,
  delete: /\b(delete|remove|archive|trash)\b/i,
  invite: /\b(invite|share)\b/i,
}

export function keepsAsDraft(userWords: string | undefined): boolean {
  return !!userWords && DRAFTING_WORDS.test(userWords)
}

export function confirmFinalAction(
  finalAction: FinalVerb | undefined,
  userWords: string | undefined,
): FinalVerb | undefined {
  if (!finalAction || !userWords) return finalAction
  if (keepsAsDraft(userWords) && !OUTCOME_WORDS[finalAction].test(userWords)) return undefined
  return finalAction
}

function isRefused(verb: FinalVerb, userWords: string): boolean {
  return new RegExp(
    String.raw`\b(don'?t|do not|never|not)\s+` + OUTCOME_WORDS[verb].source,
    'i',
  ).test(userWords)
}

export function allowedFinalVerbs(
  finalAction: FinalVerb | undefined,
  userWords: string | undefined,
): Set<FinalVerb> {
  const confirmed = confirmFinalAction(finalAction, userWords)
  const allowed = new Set<FinalVerb>(confirmed ? [confirmed] : [])
  if (!confirmed || !userWords || keepsAsDraft(userWords)) return allowed
  for (const verb of FINAL_VERBS) {
    if (OUTCOME_WORDS[verb].test(userWords) && !isRefused(verb, userWords)) allowed.add(verb)
  }
  return allowed
}

function labelOf(element: HTMLElement): string {
  const text = collapseWhitespace(
    getAccessibleText(element) ||
      element.getAttribute('title') ||
      element.getAttribute('value') ||
      '',
  )
  return truncate(text, MAX_LABEL_CHARS)
}

function isFormSubmit(element: HTMLElement): boolean {
  const inForm = element.closest('form') !== null
  if (element instanceof HTMLButtonElement) {
    return inForm && element.getAttribute('type')?.toLowerCase() === 'submit'
  }
  return element instanceof HTMLInputElement && element.type === 'submit'
}

const SEARCH_WORDS = /\b(search|find|filter)\b/i

function isSearchForm(form: HTMLFormElement | null): boolean {
  if (!form || form.querySelectorAll(FILLABLE_SELECTOR).length > 1) return false
  if (form.closest('[role="search"]') || form.querySelector('input[type="search"]')) return true
  return Array.from(form.querySelectorAll<HTMLElement>('input, button')).some((control) =>
    SEARCH_WORDS.test(`${labelOf(control)} ${control.getAttribute('placeholder') ?? ''}`),
  )
}

function formSubmitter(form: HTMLFormElement): HTMLElement | null {
  return form.querySelector<HTMLElement>(
    'button[type="submit"], input[type="submit"], button:not([type])',
  )
}

function checkEnter(element: HTMLElement): GateVerdict {
  if (element.isContentEditable || element instanceof HTMLTextAreaElement) {
    return { kind: 'final', label: getFieldLabel(element) || 'that message', verb: 'send' }
  }
  const activated = enterActivates(element)
  if (!activated) return { kind: 'free' }
  if (!(activated instanceof HTMLFormElement)) return checkClick(activated)
  if (isSearchForm(activated)) return { kind: 'free' }
  const submitter = formSubmitter(activated)
  return submitter ? checkClick(submitter) : { kind: 'final', label: 'Submit', verb: 'save' }
}

export function checkAction(
  action: BuiAction,
  element: HTMLElement | null,
  expected?: string,
): GateVerdict {
  if (!element) return { kind: 'free' }
  if (action.type === 'press') {
    return action.key === 'Enter' ? checkEnter(element) : { kind: 'free' }
  }

  if (action.type === 'fill') {
    return isSecretField(element)
      ? { kind: 'blocked', label: getFieldLabel(element) || 'that field', reason: 'secret-field' }
      : { kind: 'free' }
  }
  const clicks = action.type === 'click' || action.type === 'check' || action.type === 'uncheck'
  return clicks ? checkClick(element, expected) : { kind: 'free' }
}

function checkClick(element: HTMLElement, expected?: string): GateVerdict {
  if (element.matches(ITEM_SELECTOR)) return { kind: 'free' }
  if (isFormSubmit(element) && isSearchForm(element.closest('form'))) return { kind: 'free' }
  const label = labelOf(element)
  if (label.length > MAX_CONTROL_LABEL_CHARS) {
    return isFormSubmit(element)
      ? { kind: 'final', label: 'Submit', verb: 'save' }
      : { kind: 'free' }
  }
  if (PAYMENT_WORDS.test(label)) return { kind: 'blocked', label, reason: 'payment' }
  if (ACCOUNT_WORDS.test(label)) return { kind: 'blocked', label, reason: 'account' }
  return finalVerdict(element, label, expected)
}

function finalVerdict(element: HTMLElement, label: string, expected?: string): GateVerdict {
  for (const [verb, words] of FINAL_WORDS) {
    if (!words.test(label)) continue
    return opensForm(element, verb, expected) ? { kind: 'free' } : { kind: 'final', label, verb }
  }
  for (const [verb, words] of FINAL_WHEN_FILLED_WORDS) {
    if (words.test(label) && hasFilledEditable(element)) return { kind: 'final', label, verb }
  }
  if (isFormSubmit(element)) return { kind: 'final', label: label || 'Submit', verb: 'save' }
  return { kind: 'free' }
}
