import type { TeachState } from '@/session/teachState'

export const BUI_SAVE_TEACH_MESSAGE = 'bui/save-teach'
export const BUI_LOAD_TEACH_MESSAGE = 'bui/load-teach'
export const BUI_CLEAR_TEACH_MESSAGE = 'bui/clear-teach'

export type SaveTeachRequest = { type: typeof BUI_SAVE_TEACH_MESSAGE; state: TeachState }
export type LoadTeachRequest = { type: typeof BUI_LOAD_TEACH_MESSAGE }
export type ClearTeachRequest = { type: typeof BUI_CLEAR_TEACH_MESSAGE }
