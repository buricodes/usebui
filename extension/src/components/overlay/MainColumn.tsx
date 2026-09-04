import type { InfoChipItem, PageTarget, StatCardData, TrendRange, WorkStep } from '@/types/overlay'

import { Chip } from './Chip'
import { ShowMeOnPageCard } from './ShowMeOnPageCard'
import { StatCard } from './StatCard'
import { StatusMessage } from './StatusMessage'
import { TrendCard } from './TrendCard'
import { WorkingOnItCard } from './WorkingOnItCard'

type MainColumnProps = {
  statusHeadline: string
  stats: StatCardData[]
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
      <StatusMessage headline={statusHeadline} />

      <div className="grid flex-none grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3">
        {stats.map((stat) => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </div>

      <TrendCard title="RAM usage" ranges={trendRanges} bars={trendBars} timeLabels={trendTimeLabels} />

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

      <WorkingOnItCard title="Working on it" steps={workSteps} />

      <ShowMeOnPageCard
        title="Show me on the page"
        note="works on any site"
        targets={targets}
        quickActions={quickActions}
        onPointTarget={onPointTarget}
      />
    </div>
  )
}
