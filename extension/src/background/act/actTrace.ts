import { IS_DEVELOPMENT } from '@/lib/env'

import { backendJson } from '../backendFetch'

export function actTrace(taskId: string, event: string, text: string): void {
  if (!IS_DEVELOPMENT) return
  console.info(`[bui] [fast] ${event}: ${text}`)
  void backendJson('/api/v1/trace', { json: { taskId, event, text } })
}

export function sinceMs(start: number): number {
  return Math.round(performance.now() - start)
}
