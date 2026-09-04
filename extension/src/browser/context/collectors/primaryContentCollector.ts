import { collapseWhitespace, isVisible } from '@/browser/actions/elementFinder'

import { capUniqueTexts, prioritizeByViewport } from '../collectorUtils'

const MAX_PRIMARY_CONTENT_CHARS = 4000
const MIN_BLOCK_TEXT_LENGTH = 40
const MAX_TABLE_ROWS = 20

const SEMANTIC_SELECTOR = 'main, article, [role="main"]'
const CHROME_SELECTOR =
  'nav, header, footer, aside, [role="navigation"], [role="banner"], [role="contentinfo"]'
const TEXT_BLOCK_SELECTOR = 'p, li, blockquote, div'
const TABLE_SELECTOR = 'table'

function isChrome(element: HTMLElement): boolean {
  return element.closest(CHROME_SELECTOR) !== null
}

function isInsideTable(element: HTMLElement): boolean {
  return element.closest('table') !== null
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

function describeTable(table: HTMLTableElement): string {
  const headers = Array.from(table.querySelectorAll<HTMLElement>('thead th, tr:first-child th')).map(
    (cell) => collapseWhitespace(cell.textContent ?? ''),
  )
  const bodyRows = Array.from(table.querySelectorAll<HTMLTableRowElement>('tr')).filter(
    (row) => row.querySelector('td') !== null,
  )

  const rowLines = bodyRows.slice(0, MAX_TABLE_ROWS).map((row) => {
    const cells = Array.from(row.querySelectorAll<HTMLElement>('td')).map((cell) =>
      collapseWhitespace(cell.textContent ?? ''),
    )
    return headers.length === cells.length
      ? cells.map((cell, index) => `${headers[index]}: ${cell}`).join(', ')
      : cells.join(', ')
  })

  return rowLines.join('; ')
}

function findSemanticRoot(root: ParentNode): HTMLElement | undefined {
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(SEMANTIC_SELECTOR)).filter(
    (element) => isVisible(element) && !isChrome(element),
  )
  return prioritizeByViewport(candidates)[0]
}

function findFallbackText(root: ParentNode): string {
  const textCandidates = Array.from(root.querySelectorAll<HTMLElement>(TEXT_BLOCK_SELECTOR)).filter(
    (element) =>
      isVisible(element) &&
      !isChrome(element) &&
      !isInsideTable(element) &&
      ownTextLength(element) > MIN_BLOCK_TEXT_LENGTH,
  )
  const tableCandidates = Array.from(root.querySelectorAll<HTMLTableElement>(TABLE_SELECTOR)).filter(
    (table) => isVisible(table) && !isChrome(table),
  )

  const prioritized = prioritizeByViewport([...textCandidates, ...tableCandidates])
  const texts = prioritized.map((element) =>
    element instanceof HTMLTableElement ? describeTable(element) : getText(element),
  )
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
