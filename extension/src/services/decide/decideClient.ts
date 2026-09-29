import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'
import type { BrowserContext } from '@/types/browserContext'
import type { LastInteraction } from '@/session/lastInteraction'

import { BUI_DECIDE_MESSAGE } from './protocol'
import type { DecideMessageRequest, DecideResult } from './protocol'

export async function requestNextAction(
  context: BrowserContext,
  userRequest: string,
  plan?: string[],
  lastInteraction?: LastInteraction,
  focusRefs?: string[],
  userWords?: string,
  selectedRefs?: string[],
  taskId?: string,
): Promise<BackendResult<DecideResult>> {
  const request: DecideMessageRequest = {
    type: BUI_DECIDE_MESSAGE,
    context,
    userRequest,
    userWords: userWords || undefined,
    plan,
    lastInteraction,
    focusRefs: focusRefs && focusRefs.length > 0 ? focusRefs : undefined,
    selectedRefs: selectedRefs && selectedRefs.length > 0 ? selectedRefs : undefined,
    taskId,
  }
  return requestFromBackground<DecideResult>(request)
}
