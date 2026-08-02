import { FILLABLE_SELECTOR, getFieldLabel, isVisible } from '@/browser/actions/elementFinder'
import type { FormInfo, InputInfo } from '@/types/browserContext'

import { prioritizeByViewport } from '../collectorUtils'

const MAX_INPUTS = 25

function describeInputType(element: HTMLElement): string {
  if (element instanceof HTMLTextAreaElement) return 'textarea'
  if (element.getAttribute('contenteditable') === 'true') return 'contenteditable'
  return element.getAttribute('type') ?? 'text'
}

function describeInput(element: HTMLElement): InputInfo {
  return {
    type: describeInputType(element),
    label: getFieldLabel(element) || 'unlabeled field',
    placeholder: element.getAttribute('placeholder') ?? undefined,
    required:
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
      element.required,
  }
}

export function collectInputs(root: ParentNode = document): InputInfo[] {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(FILLABLE_SELECTOR)).filter(
    isVisible,
  )
  return prioritizeByViewport(candidates).slice(0, MAX_INPUTS).map(describeInput)
}

export function collectForms(root: ParentNode = document): FormInfo[] {
  const forms = Array.from(root.querySelectorAll<HTMLFormElement>('form'))
  return forms.map((form) => ({
    name:
      form.getAttribute('aria-label') ??
      form.getAttribute('name') ??
      form.getAttribute('id') ??
      undefined,
    inputCount: form.querySelectorAll(FILLABLE_SELECTOR).length,
  }))
}
