import {
  BUI_LIST_CONVERSATIONS_MESSAGE,
  BUI_SAVE_PANEL_MESSAGE,
} from '@/services/conversations/protocol'
import { BUI_LOAD_MEMORY_MESSAGE, BUI_SAVE_MEMORY_MESSAGE } from '@/services/memory/protocol'
import { listenFromTab } from '@/messaging'

import { loadMemory, saveMemory } from '../stores/conversationMemoryStore'
import { listConversations, recordPanel } from '../stores/savedConversationStore'

export function registerStoreHandlers() {
  listenFromTab(BUI_SAVE_MEMORY_MESSAGE, (message, tabId) => saveMemory(tabId, message.memory))
  listenFromTab(BUI_SAVE_PANEL_MESSAGE, (message, tabId) => recordPanel(tabId, message.panel))
  listenFromTab(BUI_LIST_CONVERSATIONS_MESSAGE, (_message, tabId) => listConversations(tabId))
  listenFromTab(BUI_LOAD_MEMORY_MESSAGE, (_message, tabId) => loadMemory(tabId))
}
