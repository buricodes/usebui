import type { ConversationMemory } from '@/session/conversationMemory'

import { createTabScopedStore } from './tabScopedStore'

const store = createTabScopedStore<ConversationMemory>('bui-memory')

export const saveMemory = store.save
export const loadMemory = store.load
export const clearMemory = store.clear
export const registerMemoryTabCleanup = store.registerTabCleanup
