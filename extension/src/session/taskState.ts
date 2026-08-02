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
}

export const TASK_IDLE_EXPIRY_MS = 75000

export function isTaskExpired(task: TaskState): boolean {
  return Date.now() - task.updatedAt > TASK_IDLE_EXPIRY_MS
}
