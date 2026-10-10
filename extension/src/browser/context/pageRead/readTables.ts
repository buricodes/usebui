import { collapseWhitespace } from '@/browser/dom'
import type { PageTable } from '@/types/api/models.generated'

import { isPageChrome, visibleOnce } from './pageRoot'
import { fitTables, shapeTable } from './tableShape'

const MAX_TABLES = 12
const MAX_TABLE_CHARS = 60000
const GRID_SELECTOR = '[role="table"], [role="grid"], [role="treegrid"]'
const GRID_CELL_SELECTOR =
  '[role="cell"], [role="gridcell"], [role="columnheader"], [role="rowheader"]'

function textOf(element: Element): string {
  return collapseWhitespace((element as HTMLElement).innerText ?? element.textContent ?? '')
}

type NativeParts = { header: string[]; body: string[][]; caption: string }

function nativeParts(table: HTMLTableElement): NativeParts {
  const rows = Array.from(table.rows)
  const headerRow =
    table.tHead?.rows[0] ?? rows.find((row) => row.querySelector('th') && !row.querySelector('td'))
  return {
    header: headerRow ? Array.from(headerRow.cells).map(textOf) : [],
    body: rows.filter((row) => row !== headerRow).map((row) => Array.from(row.cells).map(textOf)),
    caption: table.caption ? textOf(table.caption) : '',
  }
}

function nativeTables(tables: HTMLTableElement[]): PageTable[] {
  const shaped: PageTable[] = []
  let pendingHeader: string[] = []
  for (const table of tables) {
    const parts = nativeParts(table)
    if (parts.body.length === 0) {
      pendingHeader = parts.header
      continue
    }
    const fits = parts.header.length === 0 && pendingHeader.length === parts.body[0]?.length
    const result = shapeTable(fits ? pendingHeader : parts.header, parts.body, parts.caption)
    if (result) shaped.push(result)
    pendingHeader = []
  }
  return shaped
}

function gridTable(grid: HTMLElement): PageTable | null {
  const rows = Array.from(grid.querySelectorAll<HTMLElement>('[role="row"]'))
  const headerRow = rows.find((row) => row.querySelector('[role="columnheader"]'))
  const cellsOf = (row: HTMLElement) =>
    Array.from(row.querySelectorAll(GRID_CELL_SELECTOR)).map(textOf)
  const header = headerRow ? cellsOf(headerRow) : []
  const body = rows.filter((row) => row !== headerRow).map(cellsOf)
  return shapeTable(header, body, grid.getAttribute('aria-label') ?? '')
}

function isLayoutTable(element: HTMLElement): boolean {
  return element.querySelector(`table, ${GRID_SELECTOR}`) !== null
}

export function readTables(root: HTMLElement): PageTable[] {
  const visible = visibleOnce()
  const candidates = Array.from(
    root.querySelectorAll<HTMLElement>(`table, ${GRID_SELECTOR}`),
  ).filter((element) => visible(element) && !isPageChrome(element, root) && !isLayoutTable(element))
  const native = candidates.filter((element) => element instanceof HTMLTableElement)
  const grids = candidates.filter((element) => !(element instanceof HTMLTableElement))
  const tables = [
    ...nativeTables(native),
    ...grids.map(gridTable).filter((table) => table !== null),
  ]
  return fitTables(tables.slice(0, MAX_TABLES), MAX_TABLE_CHARS)
}
