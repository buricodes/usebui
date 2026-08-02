import { getAccessibleText, isVisible } from '@/browser/actions/elementFinder'

import { capUniqueTexts, prioritizeByViewport } from '../collectorUtils'

const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6, [role="heading"]'

export function collectHeadings(root: ParentNode = document): string[] {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(HEADING_SELECTOR)).filter(
    isVisible,
  )
  return capUniqueTexts(prioritizeByViewport(candidates).map(getAccessibleText))
}
