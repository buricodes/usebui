import { trySend } from '@/messaging'
import type { ConversationMemory } from '@/session/conversationMemory'

import { BUI_LOAD_MEMORY_MESSAGE, BUI_SAVE_MEMORY_MESSAGE } from './protocol'

export async function saveConversationMemory(memory: ConversationMemory): Promise<void> {
  await trySend({ type: BUI_SAVE_MEMORY_MESSAGE, memory })
}

export async function loadConversationMemory(): Promise<ConversationMemory | null> {
  return (await trySend({ type: BUI_LOAD_MEMORY_MESSAGE })) ?? null
}
