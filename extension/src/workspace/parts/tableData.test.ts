import { describe, expect, it } from 'vitest'

import { isNumericColumn, nextSort, sortRows, toCsv, visibleRows } from './tableData'

describe('isNumericColumn', () => {
  it('accepts prices, percents and plain counts', () => {
    expect(isNumericColumn([['£1,299'], ['12%'], ['340']], 0)).toBe(true)
    expect(isNumericColumn([['24 GB'], ['1.5k']], 0)).toBe(true)
  })

  it('rejects words', () => {
    expect(isNumericColumn([['Red Dead'], ['340']], 0)).toBe(false)
  })
})

describe('toCsv', () => {
  it('quotes cells with commas and quotes', () => {
    expect(toCsv(['Name', 'Note'], [['A, B', 'say "hi"']])).toBe('Name,Note\n"A, B","say ""hi"""')
  })
})

describe('visibleRows', () => {
  const rows = (count: number) => Array.from({ length: count }, (_, index) => [String(index)])

  it('shows short tables whole', () => {
    expect(visibleRows(rows(16), false).hidden).toBe(0)
  })

  it('folds long tables to twelve rows until expanded', () => {
    expect(visibleRows(rows(60), false)).toMatchObject({ hidden: 48 })
    expect(visibleRows(rows(60), false).rows).toHaveLength(12)
    expect(visibleRows(rows(60), true).hidden).toBe(0)
  })
})

describe('sortRows', () => {
  const rows = [
    ['E7', '£449.99'],
    ['Two', '£1,200'],
    ['Three', '£320'],
  ]

  it('sorts numbers by value, not by text', () => {
    const sorted = sortRows(rows, { column: 1, ascending: false }, true)
    expect(sorted.map((row) => row[0])).toEqual(['Two', 'E7', 'Three'])
  })

  it('leaves rows alone with no sort', () => {
    expect(sortRows(rows, null, true)).toBe(rows)
  })
})

describe('nextSort', () => {
  it('goes high to low for numbers, then low to high, then off', () => {
    const first = nextSort(null, 1, true)
    expect(first).toEqual({ column: 1, ascending: false })
    const second = nextSort(first, 1, true)
    expect(second).toEqual({ column: 1, ascending: true })
    expect(nextSort(second, 1, true)).toBeNull()
  })
})
