import { pushDebugLogs } from '@/lib/debugLog'
import type { ConversationMemory } from '@/session/conversationMemory'

import { BUI_LOAD_MEMORY_MESSAGE, BUI_SAVE_MEMORY_MESSAGE } from './protocol'

export async function saveConversationMemory(memory: ConversationMemory): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: BUI_SAVE_MEMORY_MESSAGE, memory })
  } catch (error) {
    pushDebugLogs([
      `[memory] save failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  }
}

export async function loadConversationMemory(): Promise<ConversationMemory | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_LOAD_MEMORY_MESSAGE })
    return (response as ConversationMemory | null) ?? null
  } catch (error) {
    pushDebugLogs([
      `[memory] load failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return null
  }
}
