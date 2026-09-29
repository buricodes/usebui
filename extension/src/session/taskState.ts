import type { BuiAction } from '@/ai/buiAction'
import type { FinalVerb } from '@/execution/safetyGate'
import type { LastInteraction } from '@/session/lastInteraction'

export type TaskStatus = 'active' | 'completed' | 'error' | 'stuck' | 'cancelled'

export type TaskState = {
  taskId: string
  userRequest: string
  plan: string[]
  lastInteraction: LastInteraction | undefined
  iterationCount: number
  updatedAt: number
  status: TaskStatus
  hostname: string
  userWords?: string
  values?: Record<string, string>
  finalAction?: FinalVerb
  mode?: 'demo'
  pendingAction?: BuiAction
  resumeAnyHost?: boolean
  rescued?: boolean
}

const TASK_IDLE_EXPIRY_MS = 75000

export function isExpired(updatedAt: number): boolean {
  return Date.now() - updatedAt > TASK_IDLE_EXPIRY_MS
}
