import { describe, expect, it } from 'vitest'

import type { ChartPart } from '@/types/api/models.generated'

import { splitByScale } from './chartSplit'

const chart = (series: ChartPart['series']): ChartPart => ({
  kind: 'chart',
  chart: 'line',
  title: 'Daily traffic',
  labels: ['Mon', 'Tue'],
  series,
})

describe('splitByScale', () => {
  it('keeps series of a similar size on one chart', () => {
    const part = chart([
      { name: 'Aero', values: [1149, 1100] },
      { name: 'Volt', values: [899, 880] },
    ])
    expect(splitByScale(part)).toEqual([part])
  })

  it('gives series of very different sizes their own charts', () => {
    const parts = splitByScale(
      chart([
        { name: 'Requests', values: [12400, 17500] },
        { name: 'Errors', values: [35, 96] },
        { name: 'p95 latency (ms)', values: [178, 288] },
      ]),
    )
    expect(parts.map((part) => part.title)).toEqual(['Requests', 'Errors and p95 latency (ms)'])
  })
})
