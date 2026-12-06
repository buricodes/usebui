import { describe, expect, it } from 'vitest'

import { fitTables, MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, shapeTable } from './tableShape'

describe('shapeTable', () => {
  it('drops empty rows and keeps the caption', () => {
    expect(
      shapeTable(
        ['Name', 'Price'],
        [
          ['A', '£1'],
          ['', ''],
        ],
        'Prices',
      ),
    ).toEqual({
      caption: 'Prices',
      columns: ['Name', 'Price'],
      rows: [['A', '£1']],
      total: 1,
    })
  })

  it('caps rows but reports the real total', () => {
    const body = Array.from({ length: MAX_TABLE_ROWS + 5 }, (_, index) => [String(index)])
    const table = shapeTable(['N'], body, '')
    expect(table?.rows).toHaveLength(MAX_TABLE_ROWS)
    expect(table?.total).toBe(MAX_TABLE_ROWS + 5)
  })

  it('gives blank column names when there is no header', () => {
    expect(shapeTable([], [['a', 'b']], '')?.columns).toEqual(['', ''])
  })

  it('drops columns that are empty in every row', () => {
    expect(
      shapeTable(
        ['', 'Name', ''],
        [
          ['', 'A', ''],
          ['', 'B', ''],
        ],
        '',
      ),
    ).toEqual({
      columns: ['Name'],
      rows: [['A'], ['B']],
      total: 2,
    })
  })

  it('returns nothing for a table without data', () => {
    expect(shapeTable(['A'], [], '')).toBeNull()
  })
})

describe('table budget', () => {
  it('keeps at most a fixed number of columns', () => {
    const wide = Array.from({ length: MAX_TABLE_COLUMNS + 6 }, (_, index) => `c${index}`)
    expect(shapeTable(wide, [wide], '')?.columns).toHaveLength(MAX_TABLE_COLUMNS)
  })

  it('fills the budget in page order and keeps each real total', () => {
    const table = (rows: number) => ({
      columns: ['Name'],
      rows: Array.from({ length: rows }, () => ['abcd']),
      total: rows,
    })
    const fitted = fitTables([table(3), table(10), table(4)], 35)
    expect(fitted.map((t) => t.rows.length)).toEqual([3, 2])
    expect(fitted[1]?.total).toBe(10)
  })
})
