import type { CommonBuiAction } from '@/ai/buiAction'

export type TurnAction =
  | CommonBuiAction
  | { type: 'doing'; text: string; goal: string }
  | { type: 'annotate'; text: string; goal: string }
