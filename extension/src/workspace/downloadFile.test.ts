import { describe, expect, it } from 'vitest'

import { fileStem } from './downloadFile'

describe('fileStem', () => {
  it('makes a short, safe file name', () => {
    expect(fileStem('Sales by region, H2 2026!', 'table')).toBe('sales-by-region-h2-2026')
  })

  it('falls back when nothing is left', () => {
    expect(fileStem('***', 'table')).toBe('table')
  })
})
