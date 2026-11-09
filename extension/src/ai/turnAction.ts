import type { CommonBuiAction } from '@/ai/buiAction'
import { valuesOf } from '@/lib/valuesOf'
import type { FinalAction, TurnMode } from '@/types/api/models.generated'

export type FinalVerb = FinalAction
export type DoingMode = TurnMode

export const DOING_MODES = valuesOf<DoingMode>({ demo: true, quick: true, quiet: true })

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
      mode?: DoingMode
      answerAfter?: string
    }
  | { type: 'annotate'; text: string; goal: string }
  | { type: 'panel'; text: string; goal: string; ref?: string }
  | { type: 'show_panel'; text: string; ref: string }
  | { type: 'remember'; text: string }
  | { type: 'forget'; text: string }
  | { type: 'discover'; text: string; goal: string; synonyms: string[]; answerAfter?: string }
  | { type: 'open'; text: string; url: string }
  | { type: 'research'; text: string; goal: string; refs: string[] }
  | { type: 'web'; text: string; goal: string }
