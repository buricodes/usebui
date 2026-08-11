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
}

export const TASK_IDLE_EXPIRY_MS = 75000

export function isExpired(updatedAt: number): boolean {
  return Date.now() - updatedAt > TASK_IDLE_EXPIRY_MS
}

export function isTaskExpired(task: TaskState): boolean {
  return isExpired(task.updatedAt)
}
