import { refForElement } from '@/browser/context/domTree'
import { isVisible } from '@/browser/dom'
import type { DecideResult } from '@/services/decide'

const CONTENT_SELECTOR =
  'a[href], button, input, select, textarea, h1, h2, h3, h4, p, li, tr, img, [role]'

export function wantsPageScroll(decision: DecideResult): boolean {
  return decision.source === 'navigator' && decision.action === 'scroll' && !decision.target
}

function firstBelowScreen(): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(CONTENT_SELECTOR)) {
    if (element.getBoundingClientRect().top >= window.innerHeight && isVisible(element)) {
      return element
    }
  }
  return null
}

export function pageScrollDecision(decision: DecideResult): DecideResult {
  const next = firstBelowScreen()
  return next ? { ...decision, target: refForElement(next) } : decision
}
