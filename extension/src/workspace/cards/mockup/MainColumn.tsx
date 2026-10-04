import type { InfoChipItem, PageTarget, MetricCardData, TrendRange, WorkStep } from '@/types/workspace'
import { Chip } from '@/workspace/cards/Chip'
import { PageLocationsCard } from '@/workspace/cards/PageLocationsCard'
import { MetricCard } from '@/workspace/cards/MetricCard'
import { TimeSeriesCard } from '@/workspace/cards/TimeSeriesCard'
import { ProgressStepsCard } from '@/workspace/cards/ProgressStepsCard'

import { PanelStatusLine } from './PanelStatusLine'

type MainColumnProps = {
  statusHeadline: string
  stats: MetricCardData[]
  trendRanges: TrendRange[]
  trendBars: number[]
  trendTimeLabels: string[]
  infoChips: InfoChipItem[]
  workSteps: WorkStep[]
  targets: PageTarget[]
  quickActions: string[]
  onPointTarget?: (target: PageTarget) => void
}

export function MainColumn({
  statusHeadline,
  stats,
  trendRanges,
  trendBars,
  trendTimeLabels,
  infoChips,
  workSteps,
  targets,
  quickActions,
  onPointTarget,
}: MainColumnProps) {
  return (
    <div className="box-border flex min-w-[300px] flex-[2_1_460px] flex-col gap-[14px] overflow-auto px-5 py-[18px]">
      <PanelStatusLine headline={statusHeadline} />

      <div className="grid flex-none grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3">
        {stats.map((stat) => (
          <MetricCard key={stat.id} stat={stat} />
        ))}
      </div>

      <TimeSeriesCard title="RAM usage" ranges={trendRanges} bars={trendBars} timeLabels={trendTimeLabels} />

      <div className="flex flex-none flex-wrap gap-2">
        {infoChips.map((chip) => (
          <Chip
            key={chip.label}
            background={chip.background}
            outline={chip.outline}
            textColor={chip.outline ? '#fff' : undefined}
          >
            <span>{chip.label}</span>
            {chip.sublabel && <span className="font-normal opacity-65">{chip.sublabel}</span>}
          </Chip>
        ))}
      </div>

      <ProgressStepsCard title="Working on it" steps={workSteps} />

      <PageLocationsCard
        title="Show me on the page"
        note="works on any site"
        targets={targets}
        quickActions={quickActions}
        onPointTarget={onPointTarget}
      />
    </div>
  )
}
