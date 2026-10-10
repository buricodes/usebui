import type { PageTable } from '@/types/api/models.generated'

export const MAX_TABLE_ROWS = 150
const MAX_CELL_CHARS = 200
export const MAX_TABLE_COLUMNS = 24

function cell(text: string): string {
  return text.length > MAX_CELL_CHARS ? `${text.slice(0, MAX_CELL_CHARS)}…` : text
}

function filledColumns(header: string[], rows: string[][]): number[] {
  const width = Math.max(header.length, ...rows.map((row) => row.length))
  return Array.from({ length: width }, (_, index) => index).filter((index) =>
    rows.some((row) => (row[index] ?? '') !== ''),
  )
}

export function shapeTable(header: string[], body: string[][], caption: string): PageTable | null {
  const rows = body.filter((row) => row.some((value) => value !== ''))
  if (rows.length === 0) return null
  const keep = filledColumns(header, rows).slice(0, MAX_TABLE_COLUMNS)
  const pick = (row: string[]) => keep.map((index) => cell(row[index] ?? ''))
  return {
    ...(caption ? { caption: cell(caption) } : {}),
    columns: pick(header),
    rows: rows.slice(0, MAX_TABLE_ROWS).map(pick),
    total: rows.length,
  }
}

function sizeOf(row: string[]): number {
  return row.reduce((size, value) => size + value.length + 1, 0)
}

export function fitTables(tables: PageTable[], budget: number): PageTable[] {
  const fitted: PageTable[] = []
  let left = budget
  for (const table of tables) {
    let used = sizeOf(table.columns)
    const rows: string[][] = []
    for (const row of table.rows) {
      if (used + sizeOf(row) > left) break
      used += sizeOf(row)
      rows.push(row)
    }
    if (rows.length === 0) break
    fitted.push({ ...table, rows })
    left -= used
  }
  return fitted
}
