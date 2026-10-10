import { sendMessage } from '@/messaging'

import { BUI_HAS_SESSION_MESSAGE, BUI_PROFILE_MESSAGE } from './protocol'
import type { SignedInProfile } from './protocol'

export async function hasSession(): Promise<boolean> {
  try {
    const response = await sendMessage({ type: BUI_HAS_SESSION_MESSAGE })
    return !!response?.hasSession
  } catch {
    return true
  }
}

export async function loadProfile(): Promise<SignedInProfile | null> {
  try {
    return (await sendMessage({ type: BUI_PROFILE_MESSAGE })) ?? null
  } catch {
    return null
  }
}
