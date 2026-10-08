import type { ObservationEvent } from '@/execution/outcome'
import type { BuiAction, ExecutableAction } from '@/ai/buiAction'
import type { DoingTask } from '@/session/doingTask'
import type { ContextVerification } from '@/types/browserContext'
import type { SettleResult } from '@/verification/waitForSettle'

export const MAX_ITERATIONS = 20
export const MAX_DECISIONS = 30

export type StepResult = {
  verification: ContextVerification
  events: ObservationEvent[]
  settle: SettleResult
}

export type StepExecutor = (action: ExecutableAction, task: DoingTask) => Promise<StepResult>

export type ExecutionStep = {
  action: BuiAction
  verification: ContextVerification
  events: ObservationEvent[]
  targetLabel?: string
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
    case 'press':
    case 'check':
    case 'uncheck':
    case 'slide':
      return action.target
    default:
      return undefined
  }
}

export function setsValue(action: BuiAction): boolean {
  return action.type === 'fill' || action.type === 'slide'
}
