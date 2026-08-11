import type { TeachStep } from '@/ai/buiAction'
import { isExpired } from '@/session/taskState'

export type TeachState = {
  steps: TeachStep[]
  currentIndex: number
  status: 'presenting' | 'paused'
  hostname: string
  updatedAt: number
}

export function isTeachExpired(state: TeachState): boolean {
  return isExpired(state.updatedAt)
}
