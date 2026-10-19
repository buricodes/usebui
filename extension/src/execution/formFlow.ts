import { isVisible } from '@/browser/dom'

import type { ExecutableAction } from '@/ai/buiAction'

import type { GateVerdict } from './safetyGate'

const CONTINUES_FORM = /\b(continue|next)\b/i
const OPTION = '[role="option"], [role="menuitemcheckbox"]'
const OPEN_LIST = '[role="listbox"], [role="menu"]'

export const LIST_STILL_OPEN =
  'The list is still open after this choice. Choose any other options it needs, then press Escape to close it before moving on.'

export const FORM_CONTINUES =
  'That saved this part and the form moved on to its next part. If the task covers more of the form, carry on with it; finish only when nothing is left.'

export function continuesForm(verdict: GateVerdict, allowed: boolean): boolean {
  return verdict.kind === 'final' && allowed && CONTINUES_FORM.test(verdict.label)
}

function isListOption(element: HTMLElement | null): boolean {
  return !!element && (element.matches(OPTION) || !!element.closest(OPTION))
}

export function listLeftOpen(acted: HTMLElement | null): boolean {
  if (!isListOption(acted)) return false
  return Array.from(document.querySelectorAll<HTMLElement>(OPEN_LIST)).some((list) =>
    isVisible(list),
  )
}

export const FORM_NOT_SAVED =
  'The form Bui changed on this page is not saved yet. Press its save, add or update button first (or finish here if the task says not to save), before leaving the page.'

export const FORM_NOT_SAVED_AT_END =
  'The form Bui changed on this page is not saved yet. If the task is to create, change or save something, press its save, add or update button now; otherwise finish.'

export function leavesForm(
  action: ExecutableAction,
  acted: HTMLElement | null,
  form: Element,
): boolean {
  if (action.type === 'back') return true
  if (action.type !== 'click' || !acted || form.contains(acted)) return false
  return !!acted.closest('a[href]')
}

export const STEP_NOT_STARTED =
  'Nothing has been done for this job yet: the page may show the result of an earlier job. Check it is really done for this one, and do it if not.'

const FORM_CONTROL =
  'input, select, textarea, [role="radio"], [role="checkbox"], [role="switch"], [role="option"]'

export function changesForm(action: { type: string }, acted: HTMLElement): boolean {
  if (action.type === 'fill' || action.type === 'slide') return true
  if (action.type === 'check' || action.type === 'uncheck') return true
  return action.type === 'click' && acted.matches(FORM_CONTROL)
}
