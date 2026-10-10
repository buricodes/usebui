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
