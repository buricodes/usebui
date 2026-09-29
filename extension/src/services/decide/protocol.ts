import type { BrowserContext } from '@/types/browserContext'
import type { LastInteraction } from '@/session/lastInteraction'

export const BUI_DECIDE_MESSAGE = 'bui/decide-message'
export const BUI_GENERATE_CONTENT_MESSAGE = 'bui/generate-content-message'

export type DecideMessageRequest = {
  type: typeof BUI_DECIDE_MESSAGE
  context: BrowserContext
  userRequest: string
  userWords?: string
  plan?: string[]
  lastInteraction?: LastInteraction
  focusRefs?: string[]
  selectedRefs?: string[]
  taskId?: string
}

export type RankedChoice = {
  id: string
  label: string
  probability: number
}

export type DecideResult = {
  isActionable: number
  action: 'point' | 'scroll' | 'click' | 'fill' | 'search' | 'done'
  target?: string
  confidence: number
  goalProbability: number
  stuckProbability: number
  actionProbabilities?: Record<string, number>
  targetConfidence?: number
  targetRanking?: RankedChoice[]
  candidateCount?: number
  focused?: boolean
  goalDone?: number
  lastStepOk?: number
  multipleItems?: number
  itemCount?: string
  stage?: string
  blocker?: string
  blockerConfidence?: number
  expected?: string
  latencyMs?: number
  costUsd?: number
  inputTokens?: number
}

export type GenerateContentMessageRequest = {
  type: typeof BUI_GENERATE_CONTENT_MESSAGE
  goal: string
  userWords?: string
  fieldLabel: string
  placeholder?: string
  fieldKind?: string
  values?: Record<string, string>
}
