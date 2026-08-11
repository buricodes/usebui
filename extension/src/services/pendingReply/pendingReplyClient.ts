import { pushDebugLogs } from '@/lib/debugLog'
import type { PendingReply } from '@/session/pendingReply'

import { BUI_LOAD_PENDING_REPLY_MESSAGE, BUI_SAVE_PENDING_REPLY_MESSAGE } from './protocol'

export function savePendingReply(pending: PendingReply): void {
  chrome.runtime.sendMessage({ type: BUI_SAVE_PENDING_REPLY_MESSAGE, pending }).catch((error) => {
    pushDebugLogs([
      `[pendingReply] save failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  })
}

export async function loadPendingReply(): Promise<PendingReply | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_LOAD_PENDING_REPLY_MESSAGE })
    return (response as PendingReply | null) ?? null
  } catch (error) {
    pushDebugLogs([
      `[pendingReply] load failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return null
  }
}
