import { pushDebugLogs } from '@/lib/debugLog'
import { getBrowserContext } from '@/browser/context'
import type { ResolvedAction } from '@/ai/buiAction'

import type { LastInteraction } from '@/session/lastInteraction'
import { BUI_CHAT_MESSAGE } from './protocol'
import type { ActionResolution } from './ProviderResolver'

export async function requestAiAction(
  message: string,
  lastInteraction?: LastInteraction,
  plan?: string[],
): Promise<ResolvedAction | null> {
  try {
    const context = getBrowserContext()
    const response = await chrome.runtime.sendMessage({
      type: BUI_CHAT_MESSAGE,
      text: message,
      context,
      lastInteraction,
      plan,
    })
    if (!response) {
      pushDebugLogs(['[relay] no response from background'])
      return null
    }

    const { action, plan: resolvedPlan, logs } = response as ActionResolution
    pushDebugLogs(logs)
    return { action, plan: resolvedPlan }
  } catch (error) {
    pushDebugLogs([`[relay] ${error instanceof Error ? error.message : String(error)}`])
    return null
  }
}
