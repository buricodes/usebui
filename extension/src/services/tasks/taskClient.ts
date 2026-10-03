import { trySend } from '@/messaging'
import type { TaskState } from '@/session/taskState'

import { BUI_CLEAR_TASK_MESSAGE, BUI_LOAD_TASK_MESSAGE, BUI_SAVE_TASK_MESSAGE } from './protocol'

export async function saveTaskState(task: TaskState): Promise<void> {
  await trySend({ type: BUI_SAVE_TASK_MESSAGE, task })
}

export async function loadTaskState(): Promise<TaskState | null> {
  return (await trySend({ type: BUI_LOAD_TASK_MESSAGE })) ?? null
}

export async function clearTaskState(): Promise<void> {
  await trySend({ type: BUI_CLEAR_TASK_MESSAGE })
}
