import type { ChartPart, ChartSeries } from '@/types/api/models.generated'

const SHARED_SCALE_RATIO = 10

function peak(series: ChartSeries): number {
  return Math.max(0, ...series.values.map((value) => Math.abs(value)))
}

function sameScale(a: number, b: number): boolean {
  return Math.max(a, b) <= Math.max(Math.min(a, b), 1) * SHARED_SCALE_RATIO
}

function groupByScale(series: ChartSeries[]): ChartSeries[][] {
  const groups: ChartSeries[][] = []
  for (const entry of series) {
    const group = groups.find((candidate) =>
      candidate.every((member) => sameScale(peak(member), peak(entry))),
    )
    if (group) group.push(entry)
    else groups.push([entry])
  }
  return groups
}

export function splitByScale(part: ChartPart): ChartPart[] {
  const groups = groupByScale(part.series)
  if (groups.length < 2) return [part]
  return groups.map((series) => ({
    ...part,
    title: series.map((entry) => entry.name).join(' and '),
    yAxis: series.length === 1 ? series[0]?.name : part.yAxis,
    series,
  }))
}
