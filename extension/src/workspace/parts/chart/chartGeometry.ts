import type { ChartSeries } from '@/types/api/models.generated'

import { niceScale, project } from './chartScale'
import type { Scale } from './chartScale'

const BASE_PADDING = { top: 24, right: 16, bottom: 28, left: 48 }
const AXIS_TITLE_SPACE = 20

type Padding = typeof BASE_PADDING
const MAX_BAR_WIDTH = 44
const BAR_GAP = 2
const LABEL_CHAR_WIDTH = 6.2
const LABEL_GAP = 12
const MAX_LABEL_CHARS = 16

export type Plot = { width: number; height: number; scale: Scale; band: number; padding: Padding }

export type BarRect = {
  x: number
  y: number
  width: number
  height: number
  series: number
  index: number
}

type PlotSize = {
  width: number
  height: number
  fromZero: boolean
  xTitle?: boolean
  yTitle?: boolean
}

export function plotFor(size: PlotSize, labels: string[], series: ChartSeries[]): Plot {
  const padding = {
    ...BASE_PADDING,
    left: BASE_PADDING.left + (size.yTitle ? AXIS_TITLE_SPACE : 0),
    bottom: BASE_PADDING.bottom + (size.xTitle ? AXIS_TITLE_SPACE : 0),
  }
  const values = series.flatMap((entry) => entry.values)
  const plotWidth = Math.max(0, size.width - padding.left - padding.right)
  return {
    width: plotWidth,
    height: Math.max(0, size.height - padding.top - padding.bottom),
    scale: niceScale(values, size.fromZero),
    band: labels.length > 0 ? plotWidth / labels.length : plotWidth,
    padding,
  }
}

export function yFor(value: number, plot: Plot): number {
  return plot.height - project(value, plot.scale, plot.height)
}

export function bandCentre(index: number, plot: Plot): number {
  return plot.band * index + plot.band / 2
}

export function barRects(plot: Plot, series: ChartSeries[], count: number): BarRect[] {
  const perBand = series.length
  const barWidth = Math.min(MAX_BAR_WIDTH, (plot.band * 0.7 - BAR_GAP * (perBand - 1)) / perBand)
  const groupWidth = barWidth * perBand + BAR_GAP * (perBand - 1)
  const baseline = yFor(Math.max(plot.scale.min, 0), plot)

  return Array.from({ length: count }).flatMap((_, index) =>
    series.map((entry, seriesIndex) => {
      const value = entry.values[index] ?? 0
      const top = yFor(value, plot)
      return {
        x: bandCentre(index, plot) - groupWidth / 2 + seriesIndex * (barWidth + BAR_GAP),
        y: Math.min(top, baseline),
        width: Math.max(1, barWidth),
        height: Math.abs(baseline - top),
        series: seriesIndex,
        index,
      }
    }),
  )
}

export function linePoints(plot: Plot, values: number[]): { x: number; y: number }[] {
  return values.map((value, index) => ({ x: bandCentre(index, plot), y: yFor(value, plot) }))
}

export function shortLabel(label: string): string {
  return label.length > MAX_LABEL_CHARS
    ? `${label.slice(0, MAX_LABEL_CHARS - 1).trimEnd()}…`
    : label
}

const END_LABEL_ABOVE = 10
const END_LABEL_BELOW = 18

export function endLabelY(points: { x: number; y: number }[], plotHeight: number): number {
  const last = points[points.length - 1]
  const previous = points[points.length - 2]
  if (!last) return 0
  const falling = previous !== undefined && previous.y < last.y
  return falling ? Math.min(last.y + END_LABEL_BELOW, plotHeight - 2) : last.y - END_LABEL_ABOVE
}

export function labelStride(plot: Plot, labels: string[]): number {
  const longest = Math.max(0, ...labels.map((label) => shortLabel(label).length))
  const needed = longest * LABEL_CHAR_WIDTH + LABEL_GAP
  return Math.max(1, Math.ceil(needed / Math.max(plot.band, 1)))
}

export function nearestIndex(x: number, plot: Plot, count: number): number {
  const index = Math.floor(x / Math.max(plot.band, 1))
  return Math.min(count - 1, Math.max(0, index))
}

export function roundedTopPath(rect: BarRect): string {
  const radius = Math.min(4, rect.width / 2, rect.height)
  const { x, y, width, height } = rect
  return [
    `M${x},${y + height}`,
    `V${y + radius}`,
    `Q${x},${y} ${x + radius},${y}`,
    `H${x + width - radius}`,
    `Q${x + width},${y} ${x + width},${y + radius}`,
    `V${y + height}`,
    'Z',
  ].join(' ')
}
