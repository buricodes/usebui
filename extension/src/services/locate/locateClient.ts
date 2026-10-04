import { requestFromBackground } from '@/lib/backgroundRequest'

import { BUI_LOCATE_MESSAGE } from './protocol'
import type { LocateMessageRequest, LocateResult } from './protocol'

export async function requestLocate(
  goal: string,
  userWords: string | undefined,
  steps: string[],
): Promise<LocateResult | null> {
  const request: LocateMessageRequest = { type: BUI_LOCATE_MESSAGE, goal, userWords, steps }
  const result = await requestFromBackground(request)
  if (!result.ok) {
    return null
  }
  return result.data && result.data.found ? result.data : null
}
