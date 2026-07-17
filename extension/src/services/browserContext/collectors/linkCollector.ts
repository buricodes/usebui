import { getAccessibleText, isVisible } from '@/services/elementFinder'

import { capUniqueTexts, prioritizeByViewport } from '../collectorUtils'

const LINK_SELECTOR = 'a[href]'

export function collectLinks(): string[] {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(LINK_SELECTOR)).filter(
    isVisible,
  )
  return capUniqueTexts(prioritizeByViewport(candidates).map(getAccessibleText))
}
