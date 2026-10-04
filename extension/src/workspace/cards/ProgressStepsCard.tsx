import type { WorkStep } from '@/types/workspace'

import { ProgressStepRow } from './ProgressStepRow'

type ProgressStepsCardProps = {
  title: string
  steps: WorkStep[]
}

export function ProgressStepsCard({ title, steps }: ProgressStepsCardProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-[18px] border border-white/12 bg-white/6 p-4">
      <span className="text-[13px] leading-none font-medium">{title}</span>
      {steps.map((step) => (
        <ProgressStepRow key={step.name} step={step} />
      ))}
    </div>
  )
}
