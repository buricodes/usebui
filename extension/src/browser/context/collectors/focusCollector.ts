import { getFieldLabel } from '@/browser/actions/elementFinder'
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
    return {
      type: active.tagName.toLowerCase(),
      label: getFieldLabel(active) || undefined,
      placeholder: active.getAttribute('placeholder') ?? undefined,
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
