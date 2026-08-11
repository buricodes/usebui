import type { TaskState } from '@/session/taskState'

import { createTabScopedStore } from './tabScopedStore'

const store = createTabScopedStore<TaskState>('bui-task')

export const saveTask = store.save
export const loadTask = store.load
export const clearTask = store.clear
export const registerTabCleanup = store.registerTabCleanup
