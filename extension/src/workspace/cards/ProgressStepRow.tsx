import type { WorkStep } from '@/types/workspace'

type ProgressStepRowProps = {
  step: WorkStep
}

const DOT_BY_STATUS: Record<WorkStep['status'], string> = {
  done: 'h-[9px] w-[9px] rounded-full bg-[#28C840]',
  active: 'bui-blink-slow h-[9px] w-[9px] rounded-full bg-[#F5D33F]',
  pending: 'box-border h-[9px] w-[9px] rounded-full border-[1.5px] border-white/30',
}

export function ProgressStepRow({ step }: ProgressStepRowProps) {
  return (
    <div className="flex items-center gap-[11px]">
      <span className={DOT_BY_STATUS[step.status]} />
      <span className="flex-1 text-[13px] leading-[1.4] font-normal text-white/86">
        {step.name}
      </span>
      <span className="text-[11.5px] leading-none font-normal text-white/42">{step.meta}</span>
    </div>
  )
}
