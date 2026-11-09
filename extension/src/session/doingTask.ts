import type { BuiAction } from '@/ai/buiAction'
import type { DoingMode, FinalVerb } from '@/ai/turnAction'
import type { LastInteraction } from '@/session/lastInteraction'

export type NavigatorNotes = { memory?: string; plan?: string[]; path?: string[] }

type TaskStatus = 'active' | 'completed' | 'error' | 'stuck' | 'cancelled'

export type DoingTask = {
  taskId: string
  userRequest: string
  lastInteraction: LastInteraction | undefined
  iterationCount: number
  updatedAt: number
  status: TaskStatus
  hostname: string
  userWords?: string
  values?: Record<string, string>
  finalAction?: FinalVerb
  mode?: DoingMode
  answerAfter?: string
  pendingAction?: BuiAction
  resumeAnyHost?: boolean
  rescued?: boolean
  laterSteps?: string[]
  notes?: NavigatorNotes
}

type CheckpointFields = Omit<DoingTask, 'updatedAt' | 'status' | 'hostname'> & {
  hostname?: string
}

export function buildCheckpoint(fields: CheckpointFields): DoingTask {
  return {
    ...fields,
    hostname: fields.hostname ?? window.location.hostname,
    updatedAt: Date.now(),
    status: 'active',
  }
}

const TASK_IDLE_EXPIRY_MS = 75000

export function isExpired(updatedAt: number): boolean {
  return Date.now() - updatedAt > TASK_IDLE_EXPIRY_MS
}
