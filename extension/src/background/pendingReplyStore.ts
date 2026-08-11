import type { PendingReply } from '@/session/pendingReply'

import { createTabScopedStore } from './tabScopedStore'

const store = createTabScopedStore<PendingReply>('bui-pending-reply')

export const savePendingReplyForTab = store.save
export const loadPendingReplyForTab = store.load
export const clearPendingReplyForTab = store.clear
export const registerPendingReplyTabCleanup = store.registerTabCleanup
