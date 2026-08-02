import { getAccessibleText, getElementState, isVisible } from '@/browser/actions/elementFinder'
import type { LabeledElement } from '@/types/browserContext'

import { capUniqueLabeled, prioritizeByViewport } from '../collectorUtils'

const LINK_SELECTOR = 'a[href]'

function describeLink(element: HTMLElement): LabeledElement {
  return { label: getAccessibleText(element), ...getElementState(element) }
}

export function collectLinks(root: ParentNode = document): LabeledElement[] {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(LINK_SELECTOR)).filter(isVisible)
  return capUniqueLabeled(prioritizeByViewport(candidates).map(describeLink))
}
