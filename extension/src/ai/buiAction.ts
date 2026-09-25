import type { AgentName } from '@/session/agentJob'

export type CommonBuiAction =
  | { type: 'reply'; text: string }
  | { type: 'background_task'; agentName: AgentName; jobId: number; taskType: string }

export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'fill'; target: string; value: string }
  | { type: 'autofill' }
  | { type: 'search'; query: string }
  | CommonBuiAction

export type ResolvedAction = {
  action: BuiAction
  plan?: string[]
}
