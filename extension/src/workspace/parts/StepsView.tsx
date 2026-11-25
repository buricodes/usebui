import type { StepStatus } from '@/types/api/models.generated'

import { Dot, Text } from '../kit'
import type { PartViewProps } from './panelPart'

const DOT_BY_STATUS: Record<StepStatus, { colour?: string; blink?: boolean; hollow?: boolean }> = {
  done: { colour: '#28C840' },
  active: { colour: '#FF9061', blink: true },
  pending: { hollow: true },
}

const STATUS_NOTES: Record<StepStatus, string> = {
  done: 'Done',
  active: 'In progress',
  pending: 'To do',
}

export function StepsView({ part }: PartViewProps<'steps'>) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {part.title && (
        <Text variant="emphasis" tone="strong">
          {part.title}
        </Text>
      )}
      {part.items.map((step, index) => (
        <div key={`${index}-${step.name}`} className="flex items-center gap-[11px]">
          <Dot size={9} {...DOT_BY_STATUS[step.status]} />
          <Text variant="body" tone="body" className="flex-1">
            {step.name}
          </Text>
          <Text variant="meta" tone="faint">
            {step.note ?? STATUS_NOTES[step.status]}
          </Text>
        </div>
      ))}
    </div>
  )
}
