import { pushDebugLogs } from '@/lib/debugLog'

import { BUI_HAS_SESSION_MESSAGE } from './protocol'
import type { HasSessionResponse } from './protocol'

export async function hasSession(): Promise<boolean> {
  try {
    const response = (await chrome.runtime.sendMessage({
      type: BUI_HAS_SESSION_MESSAGE,
    })) as HasSessionResponse
    return !!response?.hasSession
  } catch (error) {
    pushDebugLogs([
      `[auth] hasSession check failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return true
  }
}
