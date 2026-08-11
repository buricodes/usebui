import { getAccessibleText } from '@/browser/actions/elementFinder'
import { readElementValue } from '@/browser/actions/elementFiller'

import { getDescendantImageAlt } from './descendantSignal'
import { getBackgroundImageUrl } from './visualSignal'

export type ElementSnapshot = {
  tag: string
  role: string | null
  text: string
  value: string | null
  url: string | null
  rect: { left: number; top: number; width: number; height: number }
  style: {
    color: string
    backgroundColor: string
    fontSize: string
    display: string
    visibility: string
  }
}

const FILLABLE_TAGS = new Set(['INPUT', 'TEXTAREA'])

function readElementUrl(element: HTMLElement): string | null {
  if (element instanceof HTMLAnchorElement) return element.href || null
  if (element instanceof HTMLImageElement) return element.src || null
  return getBackgroundImageUrl(element)
}

export function describeElementSnapshot(element: HTMLElement): ElementSnapshot {
  const rect = element.getBoundingClientRect()
  const computed = getComputedStyle(element)
  const isFillable = FILLABLE_TAGS.has(element.tagName) || element.isContentEditable

  return {
    tag: element.tagName.toLowerCase(),
    role: element.getAttribute('role'),
    text: getAccessibleText(element) || getDescendantImageAlt(element) || '',
    value: isFillable ? readElementValue(element) : null,
    url: readElementUrl(element),
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    style: {
      color: computed.color,
      backgroundColor: computed.backgroundColor,
      fontSize: computed.fontSize,
      display: computed.display,
      visibility: computed.visibility,
    },
  }
}
