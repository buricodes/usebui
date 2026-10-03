import type { PageTarget } from '@/types/workspace'

import { Chip } from './Chip'
import { PageLocationRow } from './PageLocationRow'

type PageLocationsCardProps = {
  title: string
  note: string
  targets: PageTarget[]
  quickActions: string[]
  onPointTarget?: (target: PageTarget) => void
}

export function PageLocationsCard({
  title,
  note,
  targets,
  quickActions,
  onPointTarget,
}: PageLocationsCardProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-[18px] border border-white/12 bg-white/6 p-4">
      <div className="flex items-center gap-2.5">
        <span className="text-[13px] leading-none font-medium">{title}</span>
        <div className="flex-1" />
        <span className="text-[11.5px] leading-none font-normal text-white/42">{note}</span>
      </div>

      {targets.map((target) => (
        <PageLocationRow key={target.step} target={target} onPoint={onPointTarget} />
      ))}

      <div className="flex flex-wrap gap-[7px] pt-0.5">
        {quickActions.map((action) => (
          <Chip
            key={action}
            background="rgba(255,255,255,.07)"
            textColor="rgba(255,255,255,.8)"
            outline
          >
            {action}
          </Chip>
        ))}
      </div>
    </div>
  )
}
