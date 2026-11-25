import type { ChartPart } from '@/types/api/models.generated'

import { formatValue } from './chartScale'

export type Takeaway = { tone: 'high' | 'low' | 'average'; text: string }

export function averageOf(values: number[]): number | undefined {
  if (values.length === 0) return undefined
  const average = values.reduce((sum, value) => sum + value, 0) / values.length
  return Number(average.toFixed(Math.abs(average) >= 100 ? 0 : 1))
}

export function barTakeaways(part: ChartPart): Takeaway[] {
  const series = part.series[0]
  if (part.chart !== 'bar' || !series || part.labels.length < 3) return []
  const values = series.values
  const high = values.indexOf(Math.max(...values))
  const low = values.indexOf(Math.min(...values))
  const average = averageOf(values) ?? 0
  const named = part.series.length > 1 ? ` ${series.name.toLowerCase()}` : ''
  return [
    {
      tone: 'high',
      text: `Highest${named}: ${part.labels[high]} at ${formatValue(values[high] ?? 0, part.unit)}`,
    },
    {
      tone: 'low',
      text: `Lowest${named}: ${part.labels[low]} at ${formatValue(values[low] ?? 0, part.unit)}`,
    },
    { tone: 'average', text: `Average ${formatValue(average, part.unit)}` },
  ]
}
