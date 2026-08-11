import { pushDebugLogs } from '@/lib/debugLog'
import type { TeachState } from '@/session/teachState'

import { BUI_CLEAR_TEACH_MESSAGE, BUI_LOAD_TEACH_MESSAGE, BUI_SAVE_TEACH_MESSAGE } from './protocol'

export async function saveTeachState(state: TeachState): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: BUI_SAVE_TEACH_MESSAGE, state })
  } catch (error) {
    pushDebugLogs([
      `[teach] save failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  }
}

export async function loadTeachState(): Promise<TeachState | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_LOAD_TEACH_MESSAGE })
    return (response as TeachState | null) ?? null
  } catch (error) {
    pushDebugLogs([
      `[teach] load failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return null
  }
}

export async function clearTeachState(): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: BUI_CLEAR_TEACH_MESSAGE })
  } catch (error) {
    pushDebugLogs([
      `[teach] clear failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  }
}
