import type { ObservationEvent } from '@/observation'
import type { BuiAction } from '@/ai/buiAction'
import type { TaskState } from '@/session/taskState'
import type { ContextVerification } from '@/types/browserContext'
import type { SettleResult } from '@/verification/waitForSettle'

export const MAX_ITERATIONS = 8

export type StepExecutor = (
  action: Exclude<BuiAction, { type: 'reply' } | { type: 'background_task' }>,
  task: TaskState,
) => Promise<{
  verification: ContextVerification
  events: ObservationEvent[]
  settle?: SettleResult
}>

export type ExecutionStep = {
  kind: 'action'
  action: BuiAction
  verification: ContextVerification
  events: ObservationEvent[]
}

export function isSameAction(a: BuiAction, b: BuiAction): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function actionTarget(action: BuiAction): string | undefined {
  switch (action.type) {
    case 'point':
    case 'scroll':
    case 'click':
    case 'fill':
      return action.target
    default:
      return undefined
  }
}
