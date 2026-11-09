import type { SiteRecipe } from '@/types/api/models.generated'
import type { BuiAction, ExecutableAction } from '@/ai/buiAction'
import type { DoingMode, FinalVerb } from '@/ai/turnAction'
import type { BackendError } from '@/lib/backendError'
import type { ObservationEvent } from '@/execution/outcome'
import type { DecideResult } from '@/services/decide'
import type { LastInteraction } from '@/session/lastInteraction'
import type { DoingTask, NavigatorNotes } from '@/session/doingTask'
import type { ContextVerification } from '@/types/browserContext'

import type { ExecutionStep, StepExecutor } from './stepTypes'

export type JevLoopEnding =
  | 'done'
  | 'goal-reached'
  | 'not-actionable'
  | 'stuck'
  | 'repeated-done'
  | 'repeated-stuck'
  | 'no-action'
  | 'request-failed'
  | 'error'
  | 'capped'
  | 'aborted'
  | 'blocked'
  | 'no-target'
  | 'unverified'
  | 'partly-done'
  | 'refused'
  | 'demo-stopped'
  | 'left-for-user'
  | 'needs-consent'
  | 'no-field'
  | 'value-lost'

export type JevStepRecord = {
  index: number
  action: ExecutableAction
  targetLabel?: string
  verification: ContextVerification
  events: ObservationEvent[]
  changes: string[]
  tripwires: string[]
  path: 'fast' | 'slow'
}

export type JevEndingDetail = {
  blocker?: string
  label?: string
  reason?: string
  verb?: FinalVerb
  error?: BackendError
  note?: string
}

export type JevLoopOutcome = {
  ending: JevLoopEnding
  detail?: JevEndingDetail
  goal: string
  steps: JevStepRecord[]
  stepsBeforeResume: number
  lastInteraction?: LastInteraction
  finalDecision: DecideResult | null
  totalMs: number
  notes: NavigatorNotes
  recipeUsed?: string
}

export type JevLoopParams = {
  taskId: string
  userRequest: string
  userWords?: string
  values?: Record<string, string>
  finalAction?: FinalVerb
  mode?: DoingMode
  answerAfter?: string
  lastInteraction?: LastInteraction
  executeStep: StepExecutor
  onStep: (step: ExecutionStep) => void
  readRelatedStatus: (target: string) => Promise<string | undefined>
  signal: AbortSignal
  startIteration?: number
  rescued?: boolean
  laterSteps?: string[]
  notes?: NavigatorNotes
  recipes?: SiteRecipe[]
  onCheckpoint?: (task: DoingTask) => void
}

export type HistoryEntry = { action: BuiAction; fingerprint?: string }
