import type { ReactNode } from 'react'

import type { MetricFigure, MetricPart } from '@/types/api/models.generated'

import { accentAt, Chip, Figures, INK, Surface, Text } from '../kit'
import type { PartViewProps } from './panelPart'
import { Sparkline } from './Sparkline'

const GROUPED_LIMIT = 3

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

function BreakdownList({ items }: { items: MetricFigure[] }) {
  return (
    <div className="flex flex-col gap-2 border-t border-solid border-black/16 pt-2.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2.5">
          <Text variant="small" className="flex-1 opacity-70">
            {item.label}
          </Text>
          <Text variant="smallEmphasis">{item.value}</Text>
        </div>
      ))}
    </div>
  )
}

function sideContentFor(part: MetricPart): ReactNode {
  if (part.sparkline && part.sparkline.length > 0) return <Sparkline values={part.sparkline} />
  if (!part.note) return null
  return (
    <Text variant="meta" className="text-right whitespace-pre-line opacity-70">
      {part.note}
    </Text>
  )
}

function ProgressBar({ part }: { part: MetricPart }) {
  if (part.progressPercent === undefined && !part.caption?.length) return null
  return (
    <div className="flex flex-col gap-[7px]">
      {part.progressPercent !== undefined && (
        <div className="h-[5px] overflow-hidden rounded-[3px] bg-black/18">
          <div
            className="h-full rounded-[3px]"
            style={{ width: `${clampPercent(part.progressPercent)}%`, background: INK }}
          />
        </div>
      )}
      {part.caption && part.caption.length > 0 && (
        <div className="flex justify-between gap-3">
          {part.caption.map((entry) => (
            <Text key={entry} variant="meta" className="opacity-60">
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
      <Text variant="label" className="flex-1 opacity-72">
        {part.label}
      </Text>
      {part.badge && <Chip tone="onAccent">{part.badge}</Chip>}
    </div>
  )
}

export function MetricView({ part, position }: PartViewProps<'metric'>) {
  const breakdown = part.breakdown ?? []
  return (
    <Surface tint={accentAt(position)} solid className="h-full min-h-0 flex-1 gap-[14px]">
      <MetricHeader part={part} />
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-[7px]">
          <Text variant="display">{part.value}</Text>
          {part.unit && (
            <Text variant="figure" className="opacity-72">
              {part.unit}
            </Text>
          )}
        </div>
        {sideContentFor(part)}
      </div>
      <ProgressBar part={part} />
      {breakdown.length > 0 &&
        (breakdown.length <= GROUPED_LIMIT ? (
          <Figures
            figures={breakdown}
            onAccent
            className="border-t border-solid border-black/16 pt-3"
          />
        ) : (
          <BreakdownList items={breakdown} />
        ))}
    </Surface>
  )
}
