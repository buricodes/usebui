import { MAIN_CONTENT_SELECTOR, PAGE_CHROME_SELECTOR, isBuiElement, isVisible } from '@/browser/dom'

const MIN_MAIN_TEXT = 400
const SKIPPED_SELECTOR =
  'script, style, noscript, template, svg, table, [role="table"], [role="grid"], [role="treegrid"]'

export function readRoot(): HTMLElement {
  const main = Array.from(document.querySelectorAll<HTMLElement>(MAIN_CONTENT_SELECTOR)).find(
    (element) => isVisible(element) && (element.innerText ?? '').length >= MIN_MAIN_TEXT,
  )
  return main ?? document.body
}

export function isPageChrome(element: Element, root: HTMLElement): boolean {
  const chrome = element.closest(PAGE_CHROME_SELECTOR)
  return chrome !== null && root.contains(chrome) && chrome !== root
}

export function isSkippedText(element: Element, root: HTMLElement): boolean {
  return (
    element.closest(SKIPPED_SELECTOR) !== null ||
    isPageChrome(element, root) ||
    isBuiElement(element)
  )
}

export function visibleOnce() {
  const seen = new Map<Element, boolean>()
  return (element: HTMLElement) => {
    const known = seen.get(element)
    if (known !== undefined) return known
    const visible = isVisible(element)
    seen.set(element, visible)
    return visible
  }
}
