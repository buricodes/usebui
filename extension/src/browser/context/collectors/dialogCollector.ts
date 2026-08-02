import { isVisible } from '@/browser/actions/elementFinder'

import { capUniqueTexts } from '../collectorUtils'

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]'

export function describeDialog(element: HTMLElement): string {
  const label = element.getAttribute('aria-label')
  if (label) return label

  const heading = element.querySelector('h1, h2, h3, h4, h5, h6')
  if (heading?.textContent?.trim()) return heading.textContent.trim()

  return 'Untitled dialog'
}

function findDialogElements(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR)).filter(isVisible)
}

export function collectDialogs(): string[] {
  return capUniqueTexts(findDialogElements().map(describeDialog))
}

export function findActiveDialog(): HTMLElement | null {
  return findDialogElements()[0] ?? null
}
