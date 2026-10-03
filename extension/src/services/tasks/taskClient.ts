import { trySend } from '@/messaging'
import type { DoingTask } from '@/session/doingTask'

import { BUI_CLEAR_TASK_MESSAGE, BUI_LOAD_TASK_MESSAGE, BUI_SAVE_TASK_MESSAGE } from './protocol'

export async function saveDoingTask(task: DoingTask): Promise<void> {
  await trySend({ type: BUI_SAVE_TASK_MESSAGE, task })
}

export async function loadDoingTask(): Promise<DoingTask | null> {
  return (await trySend({ type: BUI_LOAD_TASK_MESSAGE })) ?? null
}

export async function clearDoingTask(): Promise<void> {
  await trySend({ type: BUI_CLEAR_TASK_MESSAGE })
}
