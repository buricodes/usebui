import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'

import { BUI_DECIDE_MESSAGE } from './protocol'
import type { DecideMessageRequest, DecideResult } from './protocol'

export type DecideQuestion = Omit<DecideMessageRequest, 'type'>

function nonEmpty(list: string[] | undefined): string[] | undefined {
  return list && list.length > 0 ? list : undefined
}

export function requestNextAction(question: DecideQuestion): Promise<BackendResult<DecideResult>> {
  const request: DecideMessageRequest = {
    ...question,
    type: BUI_DECIDE_MESSAGE,
    userWords: question.userWords || undefined,
    focusRefs: nonEmpty(question.focusRefs),
    selectedRefs: nonEmpty(question.selectedRefs),
  }
  return requestFromBackground<DecideResult>(request)
}
