import type { ChatLine } from '@/session/chatLines'

export const BUI_CHAT_MESSAGE = 'bui/chat'
export const BUI_CHAT_REQUEST_MESSAGE = 'bui/chat-request'

export type ChatMessage = { type: typeof BUI_CHAT_MESSAGE; lines: ChatLine[] }

export type ChatRequest = { type: typeof BUI_CHAT_REQUEST_MESSAGE }
