import type { CommonBuiAction } from '@/ai/buiAction'
import { valuesOf } from '@/lib/valuesOf'
import type { FinalAction } from '@/types/api/models.generated'

export type FinalVerb = FinalAction

export const FINAL_VERBS = valuesOf<FinalVerb>({
  send: true,
  post: true,
  save: true,
  delete: true,
  invite: true,
})

export type TurnAction =
  | CommonBuiAction
  | {
      type: 'doing'
      text: string
      goal: string
      values: Record<string, string>
      finalAction?: FinalVerb
      mode?: 'demo'
      answerAfter?: string
    }
  | { type: 'annotate'; text: string; goal: string }
  | { type: 'discover'; text: string; goal: string; synonyms: string[] }
  | { type: 'open'; text: string; url: string }
  | { type: 'research'; text: string; goal: string; refs: string[] }
