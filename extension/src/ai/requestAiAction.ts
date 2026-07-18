import { pushDebugLogs } from '@/lib/debugLog'
import { getBrowserContext } from '@/browser/context'
import type { BuiAction } from '@/ai/localCommands'

import type { LastInteraction } from '@/session/lastInteraction'
import { BUI_CHAT_MESSAGE } from './protocol'
import type { ActionResolution } from './ProviderResolver'

const ACTION_TIMEOUT_MS = 120000

function timeout(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms))
}

export async function requestAiAction(
  message: string,
  lastInteraction?: LastInteraction,
): Promise<BuiAction | null> {
  try {
    const context = getBrowserContext()
    const response = await Promise.race([
      chrome.runtime.sendMessage({ type: BUI_CHAT_MESSAGE, text: message, context, lastInteraction }),
      timeout(ACTION_TIMEOUT_MS),
    ])
    if (!response) {
      pushDebugLogs([`[relay] timed out after ${ACTION_TIMEOUT_MS}ms waiting for background`])
      return null
    }

    const { action, logs } = response as ActionResolution
    pushDebugLogs(logs)
    return action
  } catch (error) {
    pushDebugLogs([`[relay] ${error instanceof Error ? error.message : String(error)}`])
    return null
  }
}
