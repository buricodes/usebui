import { describe, expect, it } from 'vitest'

import { isNumericColumn, toCsv, visibleRows } from './tableData'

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
