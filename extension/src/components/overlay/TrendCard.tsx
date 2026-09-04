import { useState } from 'react'

import type { TrendRange } from '@/types/overlay'

import { BarChart } from './BarChart'
import { SegmentedToggle } from './SegmentedToggle'

type TrendCardProps = {
  title: string
  ranges: TrendRange[]
  bars: number[]
  timeLabels: string[]
}

// Above-bar value labels are only legible with a handful of bars — with a dense
// daily series they'd just clutter the chart, so they're shown automatically
// only below this count rather than needing a separate field from the caller.
const MAX_BARS_FOR_VALUE_LABELS = 8

function formatBarValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function formatDelta(bars: number[], timeLabels: string[]): string | undefined {
  const first = bars[0]
  const last = bars[bars.length - 1]
  if (first === undefined || last === undefined || first === 0 || bars.length < 2) return undefined
  const percent = ((last - first) / first) * 100
  const sign = percent >= 0 ? '+' : ''
  const rounded = Number.isInteger(percent) ? String(percent) : percent.toFixed(1)
  return `${sign}${rounded}% since ${timeLabels[0]}`
}

export function TrendCard({ title, ranges, bars, timeLabels }: TrendCardProps) {
  const [range, setRange] = useState<TrendRange>(ranges[0] ?? 'Day')
  const valueLabels = bars.length <= MAX_BARS_FOR_VALUE_LABELS ? bars.map(formatBarValue) : undefined
  const delta = formatDelta(bars, timeLabels)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[13px] rounded-[18px] border border-white/12 bg-white/6 p-4">
      <div className="flex items-center gap-3">
        <div className="flex flex-col gap-[2px]">
          <span className="text-[13px] leading-none font-medium">{title}</span>
          {delta && <span className="text-[11px] leading-none text-white/42">{delta}</span>}
        </div>
        <div className="flex-1" />
        <SegmentedToggle options={ranges} value={range} onChange={setRange} />
      </div>
      <div className="min-h-[64px] flex-1">
        <BarChart
          values={bars}
          height="100%"
          valueLabels={valueLabels}
          getColor={(value) => (value > 40 ? '#F5D33F' : 'rgba(255,255,255,.22)')}
        />
      </div>
      <div className="flex justify-between text-[11px] leading-none font-normal text-white/42">
        {timeLabels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  )
}
