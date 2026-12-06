import { describe, expect, it } from 'vitest'

import type { ChartPart } from '@/types/api/models.generated'

import { averageOf, barTakeaways } from './chartTakeaways'

const chart = (values: number[], kind: 'bar' | 'line' = 'bar'): ChartPart => ({
  kind: 'chart',
  chart: kind,
  title: 'Price',
  labels: ['E7', 'Two', 'Three'],
  series: [{ name: 'Now', values }],
})

describe('barTakeaways', () => {
  it('names the highest, lowest and average bar', () => {
    const lines = barTakeaways(chart([449, 380, 320])).map((line) => line.text)
    expect(lines[0]).toContain('E7')
    expect(lines[1]).toContain('Three')
    expect(lines[2]).toContain('Average')
  })

  it('says nothing for line charts or tiny bar charts', () => {
    expect(barTakeaways(chart([1, 2, 3], 'line'))).toEqual([])
    expect(barTakeaways({ ...chart([1, 2]), labels: ['a', 'b'] })).toEqual([])
  })
})

describe('averageOf', () => {
  it('averages values and has nothing for none', () => {
    expect(averageOf([2, 4])).toBe(3)
    expect(averageOf([])).toBeUndefined()
  })
})
