import { DIALOG_SELECTOR, isVisible } from '@/browser/dom'

export function findActiveDialog(): HTMLElement | null {
  const elements = Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR))
  return elements.find((element) => isVisible(element)) ?? null
}
