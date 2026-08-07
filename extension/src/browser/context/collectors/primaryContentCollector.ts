import { collapseWhitespace, isVisible } from '@/browser/actions/elementFinder'

import { capUniqueTexts, prioritizeByViewport } from '../collectorUtils'

const MAX_PRIMARY_CONTENT_CHARS = 1500
const MIN_BLOCK_TEXT_LENGTH = 40

const SEMANTIC_SELECTOR = 'main, article, [role="main"]'
const CHROME_SELECTOR =
  'nav, header, footer, aside, [role="navigation"], [role="banner"], [role="contentinfo"]'
const TEXT_BLOCK_SELECTOR = 'p, li, td, blockquote, div'

function isChrome(element: HTMLElement): boolean {
  return element.closest(CHROME_SELECTOR) !== null
}

function getText(element: HTMLElement): string {
  return collapseWhitespace(element.innerText || element.textContent || '')
}

function ownTextLength(element: HTMLElement): number {
  let length = 0
  for (const node of element.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) length += (node.textContent ?? '').trim().length
  }
  return length
}

function findSemanticRoot(root: ParentNode): HTMLElement | undefined {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(SEMANTIC_SELECTOR)).filter(
    (element) => isVisible(element) && !isChrome(element),
  )
  return prioritizeByViewport(candidates)[0]
}

function findFallbackText(root: ParentNode): string {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(TEXT_BLOCK_SELECTOR)).filter(
    (element) =>
      isVisible(element) && !isChrome(element) && ownTextLength(element) > MIN_BLOCK_TEXT_LENGTH,
  )
  const texts = prioritizeByViewport(candidates).map(getText)
  return capUniqueTexts(texts).join(' ')
}

export function collectPrimaryContent(root: ParentNode = document): string | undefined {
  const semanticRoot = findSemanticRoot(root)
  const text = semanticRoot ? getText(semanticRoot) : findFallbackText(root)

  if (!text) return undefined
  return text.length > MAX_PRIMARY_CONTENT_CHARS
    ? `${text.slice(0, MAX_PRIMARY_CONTENT_CHARS)}…`
    : text
}
