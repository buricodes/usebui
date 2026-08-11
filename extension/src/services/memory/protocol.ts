import type { ConversationMemory } from '@/session/conversationMemory'

export const BUI_SAVE_MEMORY_MESSAGE = 'bui/save-memory'
export const BUI_LOAD_MEMORY_MESSAGE = 'bui/load-memory'

export type SaveMemoryRequest = {
  type: typeof BUI_SAVE_MEMORY_MESSAGE
  memory: ConversationMemory
}
export type LoadMemoryRequest = { type: typeof BUI_LOAD_MEMORY_MESSAGE }
