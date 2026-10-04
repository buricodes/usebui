import type { StoredPendingReply } from '@/session/pendingReply'
import { SESSION_STORAGE_KEYS } from '@/const/storage'

import { createTabScopedStore } from './tabScopedStore'

const store = createTabScopedStore<StoredPendingReply>(SESSION_STORAGE_KEYS.pendingReplyPrefix)

export const savePendingReplyForTab = store.save
export const loadPendingReplyForTab = store.load
export const clearPendingReplyForTab = store.clear
export const registerPendingReplyTabCleanup = store.registerTabCleanup
