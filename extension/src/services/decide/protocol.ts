import type { BrowserContext } from '@/types/browserContext'
import type { LastInteraction } from '@/session/lastInteraction'

export const BUI_DECIDE_MESSAGE = 'bui/decide-message'
export const BUI_GENERATE_CONTENT_MESSAGE = 'bui/generate-content-message'

export type DecideMessageRequest = {
  type: typeof BUI_DECIDE_MESSAGE
  context: BrowserContext
  userRequest: string
  plan?: string[]
  lastInteraction?: LastInteraction
}

export type DecideResult = {
  isActionable: number
  action: 'point' | 'scroll' | 'click' | 'fill' | 'autofill' | 'search' | 'done'
  target?: string
  confidence: number
  goalProbability: number
  stuckProbability: number
}

export type GenerateContentMessageRequest = {
  type: typeof BUI_GENERATE_CONTENT_MESSAGE
  goal: string
  fieldLabel: string
}
