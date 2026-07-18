import { isVisible } from '@/browser/actions/elementFinder'

import { capUniqueTexts } from '../collectorUtils'

const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]'

function describeDialog(element: HTMLElement): string {
  const label = element.getAttribute('aria-label')
  if (label) return label

  const heading = element.querySelector('h1, h2, h3, h4, h5, h6')
  if (heading?.textContent?.trim()) return heading.textContent.trim()

  return 'Untitled dialog'
}

export function collectDialogs(): string[] {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR)).filter(
    isVisible,
  )
  return capUniqueTexts(candidates.map(describeDialog))
}
