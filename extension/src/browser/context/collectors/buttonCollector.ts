import { getAccessibleText, isVisible } from '@/browser/actions/elementFinder'

import { capUniqueTexts, prioritizeByViewport } from '../collectorUtils'

const BUTTON_SELECTOR = [
  'button',
  '[role="button"]',
  'input[type="submit"]',
  'input[type="button"]',
  'summary',
].join(', ')

export function collectButtons(): string[] {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(BUTTON_SELECTOR)).filter(
    isVisible,
  )
  return capUniqueTexts(prioritizeByViewport(candidates).map(getAccessibleText))
}
