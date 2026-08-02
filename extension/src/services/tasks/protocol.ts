import type { TaskState } from '@/session/taskState'

export const BUI_SAVE_TASK_MESSAGE = 'bui/save-task'
export const BUI_LOAD_TASK_MESSAGE = 'bui/load-task'
export const BUI_CLEAR_TASK_MESSAGE = 'bui/clear-task'

export type SaveTaskRequest = { type: typeof BUI_SAVE_TASK_MESSAGE; task: TaskState }
export type LoadTaskRequest = { type: typeof BUI_LOAD_TASK_MESSAGE }
export type ClearTaskRequest = { type: typeof BUI_CLEAR_TASK_MESSAGE }
