import { isVisible } from '@/browser/actions/elementFinder'

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]'

export function findActiveDialog(): HTMLElement | null {
  const elements = Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR))
  return elements.find((element) => isVisible(element)) ?? null
}
