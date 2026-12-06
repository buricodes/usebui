import type { ReactNode } from 'react'

import type { MetricFigure, MetricPart } from '@/types/api/models.generated'

import { Chip, Figures, Text } from '../kit'
import type { PartViewProps } from './panelPart'
import { Sparkline } from './Sparkline'

const GROUPED_LIMIT = 3

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

function BreakdownList({ items }: { items: MetricFigure[] }) {
  return (
    <div className="flex flex-col gap-2 border-t border-solid border-white/8 pt-2.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2.5">
          <Text variant="small" tone="muted" className="flex-1">
            {item.label}
          </Text>
          <Text variant="smallEmphasis" tone="strong">
            {item.value}
          </Text>
        </div>
      ))}
    </div>
  )
}

function sideContentFor(part: MetricPart): ReactNode {
  if (part.sparkline && part.sparkline.length > 0) return <Sparkline values={part.sparkline} />
  if (!part.note) return null
  return (
    <Text variant="meta" tone="muted" className="text-right whitespace-pre-line">
      {part.note}
    </Text>
  )
}

function ProgressBar({ part }: { part: MetricPart }) {
  if (part.progressPercent === undefined && !part.caption?.length) return null
  return (
    <div className="flex flex-col gap-[7px]">
      {part.progressPercent !== undefined && (
        <div className="h-1 overflow-hidden rounded-[3px] bg-white/10">
          <div
            className="h-full rounded-[3px]"
            style={{ width: `${clampPercent(part.progressPercent)}%`, background: '#FF9061' }}
          />
        </div>
      )}
      {part.caption && part.caption.length > 0 && (
        <div className="flex justify-between gap-3">
          {part.caption.map((entry) => (
            <Text key={entry} variant="meta" tone="faint">
              {entry}
            </Text>
          ))}
        </div>
      )}
    </div>
  )
}

function MetricHeader({ part }: { part: MetricPart }) {
  return (
    <div className="flex items-center gap-2.5">
      <Text variant="small" tone="muted" className="flex-1">
        {part.label}
      </Text>
      {part.badge && <Chip tone="quiet">{part.badge}</Chip>}
    </div>
  )
}

export function MetricView({ part, position }: PartViewProps<'metric'>) {
  const breakdown = part.breakdown ?? []
  return (
    <div
      className={`flex h-full min-h-0 flex-1 flex-col gap-2.5 border-y border-solid border-white/10 py-4 ${position > 0 ? 'border-l pl-5' : ''}`}
    >
      <MetricHeader part={part} />
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-[7px]">
          <Text
            variant="heading"
            tone="strong"
            style={position === 0 ? { color: '#FF9061' } : undefined}
          >
            {part.value}
          </Text>
          {part.unit && (
            <Text variant="figure" tone="muted">
              {part.unit}
            </Text>
          )}
        </div>
        {sideContentFor(part)}
      </div>
      <ProgressBar part={part} />
      {breakdown.length > 0 &&
        (breakdown.length <= GROUPED_LIMIT ? (
          <Figures figures={breakdown} className="border-t border-solid border-white/8 pt-3" />
        ) : (
          <BreakdownList items={breakdown} />
        ))}
    </div>
  )
}
