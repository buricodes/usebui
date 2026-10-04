import type { ReactNode } from 'react'

import type { StatBreakdownItem, MetricCardData } from '@/types/workspace'

import { BarChart } from './BarChart'

type MetricCardProps = {
  stat: MetricCardData
}

function BreakdownGroup({ items }: { items: StatBreakdownItem[] }) {
  return (
    <div className="flex gap-4 border-t border-black/16 pt-0.5">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-1 pt-2.5">
          <span className="text-[10.5px] leading-none font-normal tracking-[.06em] uppercase opacity-60">
            {item.label}
          </span>
          <span className="text-[13px] leading-none font-medium">{item.value}</span>
        </div>
      ))}
    </div>
  )
}

function BreakdownList({ items }: { items: StatBreakdownItem[] }) {
  return (
    <div className="flex flex-col gap-2 border-t border-black/16 pt-2.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2.5">
          <span className="flex-1 text-[12px] leading-none font-normal opacity-70">
            {item.label}
          </span>
          <span className="text-[12.5px] leading-none font-medium">{item.value}</span>
        </div>
      ))}
    </div>
  )
}

function sideContentFor(stat: MetricCardData): ReactNode {
  if (stat.sparkline) {
    return (
      <BarChart
        values={stat.sparkline}
        height="30px"
        barWidth="5px"
        gap="3px"
        getColor={(value) => `rgba(26,26,26,${value > 60 ? '.85' : '.35'})`}
      />
    )
  }
  return (
    <span className="text-right text-[11.5px] leading-[1.35] font-normal whitespace-pre-line opacity-70">
      {stat.note}
    </span>
  )
}

export function MetricCard({ stat }: MetricCardProps) {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-[14px] rounded-[20px] p-[18px] text-[#1a1a1a]"
      style={{ background: stat.accentColor }}
    >
      <div className="flex items-center gap-2.5">
        <span className="text-[11px] font-medium tracking-[.08em] uppercase opacity-72">
          {stat.label}
        </span>
        <div className="flex-1" />
        <span className="rounded-full bg-black/14 px-[9px] py-[5px] text-[11px] leading-none font-medium">
          {stat.badge}
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-[7px]">
          <span className="text-[38px] leading-none font-normal tracking-[-.01em]">
            {stat.value}
          </span>
          <span className="text-[13px] leading-none font-medium opacity-72">{stat.unit}</span>
        </div>
        {sideContentFor(stat)}
      </div>

      <div className="flex flex-col gap-[7px]">
        <div className="h-[5px] overflow-hidden rounded-[3px] bg-black/18">
          <div
            className="h-full rounded-[3px] bg-[#1a1a1a]"
            style={{ width: `${stat.progressPercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[10.5px] leading-none font-normal opacity-60">
          {stat.caption.map((entry) => (
            <span key={entry}>{entry}</span>
          ))}
        </div>
      </div>

      {stat.breakdownLayout === 'grouped' ? (
        <BreakdownGroup items={stat.breakdown} />
      ) : (
        <BreakdownList items={stat.breakdown} />
      )}
    </div>
  )
}
