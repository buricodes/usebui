import type { BrowserContext } from '@/types/browserContext'

import type { LastInteraction } from '@/session/lastInteraction'

export const BUI_CHAT_MESSAGE = 'bui/chat-message'
export const BUI_CORRECT_MESSAGE = 'bui/correct-message'

export type ChatMessageRequest = {
  type: typeof BUI_CHAT_MESSAGE
  text: string
  context: BrowserContext
  lastInteraction?: LastInteraction
  plan?: string[]
}

export type CorrectMessageRequest = {
  type: typeof BUI_CORRECT_MESSAGE
  text: string
}
