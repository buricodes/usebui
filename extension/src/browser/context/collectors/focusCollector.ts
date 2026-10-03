import { getFieldLabel, isSecretField } from '@/browser/dom'
import { readElementValue } from '@/browser/actions/elementFiller'
import { truncate } from '@/lib/text'
import type { FocusedElementInfo } from '@/types/browserContext'

const MAX_LABEL_LENGTH = 80

export function collectFocusedElement(): FocusedElementInfo | undefined {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || active === document.body) return undefined

  const isFillable =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active.getAttribute('contenteditable') === 'true'

  if (isFillable) {
    const label = getFieldLabel(active)
    const value = isSecretField(active, label) ? undefined : readElementValue(active)

    return {
      type: active.tagName.toLowerCase(),
      label: label || undefined,
      placeholder: active.getAttribute('placeholder') ?? undefined,
      value: value || undefined,
    }
  }

  const isLeaf = active.children.length === 0
  const containerLabel =
    active.getAttribute('aria-label') ?? (isLeaf ? active.textContent?.trim() : undefined)

  return {
    type: active.tagName.toLowerCase(),
    label: containerLabel ? truncate(containerLabel, MAX_LABEL_LENGTH) : undefined,
  }
}
