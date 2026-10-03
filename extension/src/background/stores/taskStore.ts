import type { TaskState } from '@/session/taskState'

import { createTabScopedStore } from './tabScopedStore'
import { SESSION_STORAGE_KEYS } from '@/const/storage'

const store = createTabScopedStore<TaskState>(SESSION_STORAGE_KEYS.taskPrefix)

export const saveTask = store.save
export const loadTask = store.load
export const clearTask = store.clear
export const registerTabCleanup = store.registerTabCleanup
