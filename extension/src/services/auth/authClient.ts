import { sendMessage } from '@/messaging'

import { BUI_HAS_SESSION_MESSAGE } from './protocol'

export async function hasSession(): Promise<boolean> {
  try {
    const response = await sendMessage({ type: BUI_HAS_SESSION_MESSAGE })
    return !!response?.hasSession
  } catch {
    return true
  }
}
