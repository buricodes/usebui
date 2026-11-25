import { useState } from 'react'
import type { PointerEvent } from 'react'

import type { ChartPart } from '@/types/api/models.generated'
import { useElementWidth } from '@/hooks/useElementWidth'

import type { PartViewProps } from '../panelPart'
import { SVG_TEXT, Text } from '../../kit'
import { ChartAxes } from './ChartAxes'
import { BarMarks, LineMarks } from './ChartMarks'
import { bandCentre, nearestIndex, plotFor, yFor } from './chartGeometry'
import type { Plot } from './chartGeometry'
import { changeSinceFirst, formatValue, seriesColour } from './chartScale'
import { splitByScale } from './chartSplit'
import { averageOf, barTakeaways } from './chartTakeaways'
import type { Takeaway } from './chartTakeaways'

const CHART_HEIGHT = 260

function ChartLegend({ part }: { part: ChartPart }) {
  if (part.series.length < 2) return null
  const isLine = part.chart === 'line'
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {part.series.map((entry, index) => (
        <Text key={entry.name} variant="meta" tone="soft" className="flex items-center gap-1.5">
          <span
            className={isLine ? 'h-[2px] w-3.5 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'}
            style={{ background: seriesColour(index, part.series.length) }}
          />
          {entry.name}
        </Text>
      ))}
    </div>
  )
}

function ChartTooltip({ part, index, plot }: { part: ChartPart; index: number; plot: Plot }) {
  const x = plot.padding.left + bandCentre(index, plot)
  const flip = x > plot.width / 2 + plot.padding.left
  return (
    <div
      className="pointer-events-none absolute top-2 flex min-w-[120px] flex-col gap-1.5 rounded-lg border border-white/12 bg-[#1d2021] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,.4)]"
      style={flip ? { right: `calc(100% - ${x - 10}px)` } : { left: x + 10 }}
    >
      <Text variant="meta" tone="muted">
        {part.labels[index]}
      </Text>
      {part.series.map((entry, seriesIndex) => (
        <Text key={entry.name} variant="small" className="flex items-center gap-2">
          <span
            className="h-[2px] w-3 rounded-full"
            style={{ background: seriesColour(seriesIndex, part.series.length) }}
          />
          <span className="font-medium text-white tabular-nums">
            {formatValue(entry.values[index] ?? 0, part.unit)}
          </span>
          {part.series.length > 1 && <span className="text-white/55">{entry.name}</span>}
        </Text>
      ))}
    </div>
  )
}

const TAKEAWAY_DOT: Record<Takeaway['tone'], string> = {
  high: '#FF9061',
  low: '#6EE7B7',
  average: 'rgba(255,255,255,.5)',
}

function Takeaways({ part }: { part: ChartPart }) {
  const lines = barTakeaways(part)
  if (lines.length === 0) return null
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1">
      {lines.map((line) => (
        <Text key={line.text} variant="small" tone="soft" className="flex items-center gap-2">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: TAKEAWAY_DOT[line.tone] }}
          />
          {line.text}
        </Text>
      ))}
    </div>
  )
}

function AverageLine({ part, plot }: { part: ChartPart; plot: Plot }) {
  const average =
    part.chart === 'bar' && part.labels.length >= 3
      ? averageOf(part.series[0]?.values ?? [])
      : undefined
  if (average === undefined) return null
  const y = yFor(average, plot)
  return (
    <g>
      <line
        x1={0}
        x2={plot.width}
        y1={y}
        y2={y}
        stroke="rgba(255,255,255,.45)"
        strokeDasharray="4 4"
      />
      <text x={plot.width} y={y - 5} textAnchor="end" className={SVG_TEXT.axis}>
        avg {formatValue(average, part.unit)}
      </text>
    </g>
  )
}

function Crosshair({ plot, index }: { plot: Plot; index: number }) {
  const x = bandCentre(index, plot)
  return <line x1={x} x2={x} y1={0} y2={plot.height} stroke="rgba(255,255,255,.25)" />
}

function SingleChart({ part }: { part: ChartPart }) {
  const { ref, width } = useElementWidth<HTMLDivElement>()
  const [hovered, setHovered] = useState<number | null>(null)
  const count = part.labels.length
  const isLine = part.chart === 'line'
  const size = {
    width,
    height: CHART_HEIGHT,
    fromZero: !isLine,
    xTitle: Boolean(part.xAxis),
    yTitle: Boolean(part.yAxis),
  }
  const plot = plotFor(size, part.labels, part.series)
  const delta = isLine ? changeSinceFirst(part) : undefined
  const Marks = isLine ? LineMarks : BarMarks

  function track(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    setHovered(nearestIndex(event.clientX - box.left, plot, count))
  }

  return (
    <figure className="m-0 flex min-h-0 flex-1 flex-col gap-[13px]">
      <figcaption className="flex flex-col gap-[2px]">
        <Text variant="emphasis" tone="strong">
          {part.title}
        </Text>
        {delta && (
          <Text variant="meta" tone="faint">
            {delta}
          </Text>
        )}
      </figcaption>
      <ChartLegend part={part} />
      <div ref={ref} className="relative w-full" style={{ height: CHART_HEIGHT }}>
        {width > 0 && count > 0 && (
          <svg width={width} height={CHART_HEIGHT} role="img" aria-label={part.title}>
            <g transform={`translate(${plot.padding.left},${plot.padding.top})`}>
              <ChartAxes plot={plot} labels={part.labels} xTitle={part.xAxis} yTitle={part.yAxis} />
              {hovered !== null && isLine && <Crosshair plot={plot} index={hovered} />}
              <Marks
                plot={plot}
                series={part.series}
                count={count}
                hovered={hovered}
                unit={part.unit}
              />
              <AverageLine part={part} plot={plot} />
              <rect
                width={plot.width}
                height={plot.height}
                fill="transparent"
                onPointerMove={track}
                onPointerLeave={() => setHovered(null)}
              />
            </g>
          </svg>
        )}
        {hovered !== null && <ChartTooltip part={part} index={hovered} plot={plot} />}
      </div>
      <Takeaways part={part} />
    </figure>
  )
}

export function ChartView({ part }: PartViewProps<'chart'>) {
  const charts = splitByScale(part)
  if (charts.length === 1) return <SingleChart part={part} />
  return (
    <div className="flex flex-col gap-6">
      <Text variant="emphasis" tone="soft">
        {part.title}
      </Text>
      {charts.map((chart) => (
        <SingleChart key={chart.title} part={chart} />
      ))}
    </div>
  )
}
