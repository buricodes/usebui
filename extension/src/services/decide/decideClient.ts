import type { BrowserContext } from '@/types/browserContext'
import type { LastInteraction } from '@/session/lastInteraction'

import { BUI_DECIDE_MESSAGE } from './protocol'
import type { DecideMessageRequest, DecideResult } from './protocol'

export async function requestNextAction(
  context: BrowserContext,
  userRequest: string,
  plan?: string[],
  lastInteraction?: LastInteraction,
): Promise<DecideResult | null> {
  const request: DecideMessageRequest = {
    type: BUI_DECIDE_MESSAGE,
    context,
    userRequest,
    plan,
    lastInteraction,
  }
  const result = await chrome.runtime.sendMessage(request)
  return (result as DecideResult | null) ?? null
}
