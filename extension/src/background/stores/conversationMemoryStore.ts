import type { ConversationMemory } from '@/session/conversationMemory'

import { createTabScopedStore } from './tabScopedStore'
import { SESSION_STORAGE_KEYS } from '@/const/storage'

const store = createTabScopedStore<ConversationMemory>(SESSION_STORAGE_KEYS.memoryPrefix)

export const saveMemory = store.save
export const loadMemory = store.load
export const registerMemoryTabCleanup = store.registerTabCleanup
