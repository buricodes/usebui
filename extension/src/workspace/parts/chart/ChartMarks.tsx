import type { ChartSeries } from '@/types/api/models.generated'

import { SVG_TEXT } from '../../kit'
import { barRects, endLabelY, linePoints, roundedTopPath } from './chartGeometry'
import type { BarRect, Plot } from './chartGeometry'
import { formatValue, labelsEveryBar, seriesColour, singleBarColour } from './chartScale'

const SURFACE = '#121415'

type MarksProps = {
  plot: Plot
  series: ChartSeries[]
  count: number
  hovered: number | null
  unit?: string
}

function barFill(rect: BarRect, series: ChartSeries[]): string {
  if (series.length > 1) return seriesColour(rect.series, series.length)
  const values = series[0]?.values ?? []
  return singleBarColour(values[rect.index] ?? 0, Math.max(...values, 0))
}

function BarValue({ rect, series, unit }: { rect: BarRect; series: ChartSeries[]; unit?: string }) {
  const values = series[0]?.values ?? []
  const value = values[rect.index] ?? 0
  const isPeak = value === Math.max(...values)
  return (
    <text
      x={rect.x + rect.width / 2}
      y={rect.y - 6}
      textAnchor="middle"
      className={SVG_TEXT.value}
      fill={isPeak ? '#FF9061' : 'rgba(255,255,255,.42)'}
    >
      {formatValue(value, unit)}
    </text>
  )
}

export function BarMarks({ plot, series, count, hovered, unit }: MarksProps) {
  const labelled = labelsEveryBar(series.length, count)
  return (
    <g>
      {barRects(plot, series, count).map((rect) => (
        <g
          key={`${rect.series}-${rect.index}`}
          opacity={hovered === null || hovered === rect.index ? 1 : 0.55}
        >
          <path d={roundedTopPath(rect)} fill={barFill(rect, series)} />
          {labelled && <BarValue rect={rect} series={series} unit={unit} />}
        </g>
      ))}
    </g>
  )
}

export function LineMarks({ plot, series, hovered, unit }: MarksProps) {
  const labelled = series.length <= 4
  return (
    <g>
      {series.map((entry, seriesIndex) => {
        const colour = seriesColour(seriesIndex, series.length)
        const points = linePoints(plot, entry.values)
        const last = points[points.length - 1]
        const focus = hovered !== null ? points[hovered] : undefined
        return (
          <g key={entry.name}>
            <polyline
              points={points.map((point) => `${point.x},${point.y}`).join(' ')}
              fill="none"
              stroke={colour}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {last && (
              <circle
                cx={last.x}
                cy={last.y}
                r={4}
                fill={colour}
                stroke={SURFACE}
                strokeWidth={2}
              />
            )}
            {focus && (
              <circle
                cx={focus.x}
                cy={focus.y}
                r={5}
                fill={colour}
                stroke={SURFACE}
                strokeWidth={2}
              />
            )}
            {labelled && last && (
              <text
                x={last.x}
                y={endLabelY(points, plot.height)}
                textAnchor="end"
                className={SVG_TEXT.endLabel}
              >
                {formatValue(entry.values[entry.values.length - 1] ?? 0, unit)}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
