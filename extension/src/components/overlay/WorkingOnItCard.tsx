import type { WorkStep } from '@/types/overlay'

import { StepRow } from './StepRow'

type WorkingOnItCardProps = {
  title: string
  steps: WorkStep[]
}

export function WorkingOnItCard({ title, steps }: WorkingOnItCardProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-[18px] border border-white/12 bg-white/6 p-4">
      <span className="text-[13px] leading-none font-medium">{title}</span>
      {steps.map((step) => (
        <StepRow key={step.name} step={step} />
      ))}
    </div>
  )
}
