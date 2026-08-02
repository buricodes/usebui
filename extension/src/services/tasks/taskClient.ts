import { pushDebugLogs } from '@/lib/debugLog'
import type { TaskState } from '@/session/taskState'

import { BUI_CLEAR_TASK_MESSAGE, BUI_LOAD_TASK_MESSAGE, BUI_SAVE_TASK_MESSAGE } from './protocol'

export async function saveTaskState(task: TaskState): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: BUI_SAVE_TASK_MESSAGE, task })
  } catch (error) {
    pushDebugLogs([`[task] save failed: ${error instanceof Error ? error.message : String(error)}`])
  }
}

export async function loadTaskState(): Promise<TaskState | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_LOAD_TASK_MESSAGE })
    return (response as TaskState | null) ?? null
  } catch (error) {
    pushDebugLogs([`[task] load failed: ${error instanceof Error ? error.message : String(error)}`])
    return null
  }
}

export async function clearTaskState(): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: BUI_CLEAR_TASK_MESSAGE })
  } catch (error) {
    pushDebugLogs([
      `[task] clear failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  }
}
