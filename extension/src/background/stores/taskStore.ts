import type { DoingTask } from '@/session/doingTask'
import { SESSION_STORAGE_KEYS } from '@/const/storage'

import { createTabScopedStore } from './tabScopedStore'

const store = createTabScopedStore<DoingTask>(SESSION_STORAGE_KEYS.taskPrefix)

export const saveTask = store.save
export const loadTask = store.load
export const clearTask = store.clear
export const registerTabCleanup = store.registerTabCleanup
