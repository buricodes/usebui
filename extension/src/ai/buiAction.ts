import type { AgentName } from '@/session/agentJob'
import type { PressKey, TaskType } from '@/types/api/models.generated'

export type CommonBuiAction =
  | { type: 'reply'; text: string }
  | { type: 'background_task'; agentName: AgentName; jobId: number; taskType: TaskType }

export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'fill'; target: string; value: string }
  | { type: 'press'; target: string; key: PressKey }
  | { type: 'check'; target: string }
  | { type: 'uncheck'; target: string }
  | { type: 'back' }
  | { type: 'slide'; target: string; to: number }
  | { type: 'search'; query: string }
  | CommonBuiAction

export type ExecutableAction = Exclude<BuiAction, CommonBuiAction>
