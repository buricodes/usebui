import type { CommonBuiAction } from '@/ai/buiAction'

export const FINAL_VERBS = ['send', 'post', 'save', 'delete', 'invite'] as const

export type FinalVerb = (typeof FINAL_VERBS)[number]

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
