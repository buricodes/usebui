import type { PendingReply } from '@/session/pendingReply'

import { createTabScopedStore } from './tabScopedStore'
import { SESSION_STORAGE_KEYS } from '@/const/storage'

const store = createTabScopedStore<PendingReply>(SESSION_STORAGE_KEYS.pendingReplyPrefix)

export const savePendingReplyForTab = store.save
export const loadPendingReplyForTab = store.load
export const clearPendingReplyForTab = store.clear
export const registerPendingReplyTabCleanup = store.registerTabCleanup
