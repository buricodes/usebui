import { pushDebugLogs } from '@/lib/debugLog'

import { BUI_CORRECT_MESSAGE } from './protocol'
import type { CorrectionResolution } from './ProviderResolver'

export async function requestTextCorrection(text: string): Promise<string | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_CORRECT_MESSAGE, text })
    if (!response) {
      pushDebugLogs(['[relay] no response from background'])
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
