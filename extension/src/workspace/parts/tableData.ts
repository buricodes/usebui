const NUMBER_LIKE = /^[-+]?[£$€¥]?\s?\d[\d,]*(\.\d+)?\s?(%|[kKmMbB]|[a-zA-Z]{1,3})?$/

export function isNumericColumn(rows: string[][], column: number): boolean {
  const cells = rows.map((row) => (row[column] ?? '').trim()).filter((cell) => cell !== '')
  return cells.length > 0 && cells.every((cell) => NUMBER_LIKE.test(cell))
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

export function toCsv(columns: string[], rows: string[][]): string {
  return [columns, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')
}

const FOLDED_ROWS = 12
const FOLD_AFTER = 16

export function visibleRows(rows: string[][], expanded: boolean) {
  if (expanded || rows.length <= FOLD_AFTER) return { rows, hidden: 0 }
  return { rows: rows.slice(0, FOLDED_ROWS), hidden: rows.length - FOLDED_ROWS }
}

export type TableSort = { column: number; ascending: boolean }

function cellNumber(cell: string): number {
  const number = Number.parseFloat(cell.replace(/[^\d.-]/g, ''))
  return Number.isNaN(number) ? Number.NEGATIVE_INFINITY : number
}

export function sortRows(rows: string[][], sort: TableSort | null, numeric: boolean): string[][] {
  if (!sort) return rows
  const { column, ascending } = sort
  const direction = ascending ? 1 : -1
  return [...rows].sort((a, b) => {
    const left = a[column] ?? ''
    const right = b[column] ?? ''
    const order = numeric
      ? cellNumber(left) - cellNumber(right)
      : left.localeCompare(right, 'en-GB')
    return order * direction
  })
}

export function nextSort(
  current: TableSort | null,
  column: number,
  numeric: boolean,
): TableSort | null {
  if (current?.column !== column) return { column, ascending: !numeric }
  if (current.ascending === !numeric) return { column, ascending: numeric }
  return null
}
