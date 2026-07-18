import { pushDebugLogs } from '@/lib/debugLog'

import { BUI_CORRECT_MESSAGE } from './protocol'
import type { CorrectionResolution } from './ProviderResolver'

const CORRECTION_TIMEOUT_MS = 120000

function timeout(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms))
}

export async function requestTextCorrection(text: string): Promise<string | null> {
  try {
    const response = await Promise.race([
      chrome.runtime.sendMessage({ type: BUI_CORRECT_MESSAGE, text }),
      timeout(CORRECTION_TIMEOUT_MS),
    ])
    if (!response) {
      pushDebugLogs([`[relay] timed out after ${CORRECTION_TIMEOUT_MS}ms waiting for background`])
      return null
    }

    const { correction, logs } = response as CorrectionResolution
    pushDebugLogs(logs)
    return correction
  } catch (error) {
    pushDebugLogs([`[relay] ${error instanceof Error ? error.message : String(error)}`])
    return null
  }
}
