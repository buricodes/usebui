import { getFieldLabel } from '@/browser/actions/elementFinder'
import { readElementValue } from '@/browser/actions/elementFiller'
import type { FocusedElementInfo } from '@/types/browserContext'

const MAX_LABEL_LENGTH = 80

function truncate(text: string): string {
  return text.length > MAX_LABEL_LENGTH ? `${text.slice(0, MAX_LABEL_LENGTH)}…` : text
}

export function collectFocusedElement(): FocusedElementInfo | undefined {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || active === document.body) return undefined

  const isFillable =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active.getAttribute('contenteditable') === 'true'

  if (isFillable) {
    // INFO: never expose password contents to the model — nothing legitimate to "fix" there anyway.
    const isPassword = active instanceof HTMLInputElement && active.type === 'password'
    const value = isPassword ? undefined : readElementValue(active)

    return {
      type: active.tagName.toLowerCase(),
      label: getFieldLabel(active) || undefined,
      placeholder: active.getAttribute('placeholder') ?? undefined,
      value: value || undefined,
    }
  }

  const isLeaf = active.children.length === 0
  const containerLabel =
    active.getAttribute('aria-label') ?? (isLeaf ? active.textContent?.trim() : undefined)

  return {
    type: active.tagName.toLowerCase(),
    label: containerLabel ? truncate(containerLabel) : undefined,
  }
}
