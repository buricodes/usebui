import type { TeachState } from '@/session/teachState'

import { createTabScopedStore } from './tabScopedStore'

const store = createTabScopedStore<TeachState>('bui-teach')

export const saveTeach = store.save
export const loadTeach = store.load
export const clearTeach = store.clear
export const registerTeachTabCleanup = store.registerTabCleanup
