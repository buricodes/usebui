import type { BuiAction } from '../buiAi'

import { BUI_RESOLVE_MESSAGE } from './protocol'

const GEMINI_TIMEOUT_MS = 4000

function timeout(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms))
}

export async function resolveWithGemini(message: string): Promise<BuiAction | null> {
  try {
    const response = await Promise.race([
      chrome.runtime.sendMessage({ type: BUI_RESOLVE_MESSAGE, text: message }),
      timeout(GEMINI_TIMEOUT_MS),
    ])
    return (response as BuiAction | null) ?? null
  } catch {
    return null
  }
}
