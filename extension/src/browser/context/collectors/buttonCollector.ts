import { getAccessibleText, getElementState, isVisible } from '@/browser/actions/elementFinder'
import type { LabeledElement } from '@/types/browserContext'

import { capUniqueLabeled, prioritizeByViewport } from '../collectorUtils'

const BUTTON_SELECTOR = [
  'button',
  '[role="button"]',
  'input[type="submit"]',
  'input[type="button"]',
  'summary',
].join(', ')

function describeButton(element: HTMLElement): LabeledElement {
  return { label: getAccessibleText(element), ...getElementState(element) }
}

export function collectButtons(root: ParentNode = document): LabeledElement[] {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(BUTTON_SELECTOR)).filter(
    isVisible,
  )
  return capUniqueLabeled(prioritizeByViewport(candidates).map(describeButton))
}
