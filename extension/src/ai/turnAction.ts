import type { FinalVerb } from '@/execution/safetyGate'
import type { CommonBuiAction } from '@/ai/buiAction'

export type TurnAction =
  | CommonBuiAction
  | {
      type: 'doing'
      text: string
      goal: string
      values: Record<string, string>
      finalAction?: FinalVerb
      mode?: 'demo'
    }
  | { type: 'annotate'; text: string; goal: string }
  | { type: 'discover'; text: string; goal: string; synonyms: string[] }
