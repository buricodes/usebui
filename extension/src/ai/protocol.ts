import type { BrowserContext } from '@/types/browserContext'

import type { LastInteraction } from '@/session/lastInteraction'

export const BUI_CHAT_MESSAGE = 'bui/chat-message'

export type ChatMessageRequest = {
  type: typeof BUI_CHAT_MESSAGE
  text: string
  context: BrowserContext
  lastInteraction?: LastInteraction
  plan?: string[]
}
