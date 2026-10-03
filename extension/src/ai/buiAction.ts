import type { AgentName } from '@/session/agentJob'
import type { TaskType } from '@/types/api/models.generated'

export type CommonBuiAction =
  | { type: 'reply'; text: string }
  | { type: 'background_task'; agentName: AgentName; jobId: number; taskType: TaskType }

export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'fill'; target: string; value: string }
  | { type: 'search'; query: string }
  | CommonBuiAction

export type ExecutableAction = Exclude<BuiAction, CommonBuiAction>
