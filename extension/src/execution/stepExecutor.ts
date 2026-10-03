import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import { normalizeSearchInput } from '@/services/tabs/searchQuery'
import { withVerification } from '@/verification/withVerification'
import { enrichVerification } from '@/verification/enrichVerification'
import type { SettleResult } from '@/verification/waitForSettle'
import { deriveObservationEvents } from '@/execution/outcome'
import type { ObservationEvent } from '@/execution/outcome'
import type { ExecutableAction } from '@/ai/buiAction'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { DoingTask } from '@/session/doingTask'
import type { ContextVerification } from '@/types/browserContext'
import type { StepExecutor } from '@/execution/stepTypes'

export type ActionHandlers = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<FillResult>
}

function openSearch(query: string, task: DoingTask): Promise<boolean> {
  return chrome.runtime
    .sendMessage({ type: BUI_OPEN_URL_MESSAGE, url: normalizeSearchInput(query), task })
    .then(
      () => true,
      () => false,
    )
}

async function performAction(
  action: ExecutableAction,
  handlers: ActionHandlers,
  task: DoingTask,
): Promise<unknown> {
  switch (action.type) {
    case 'point':
      return handlers.onPointToElement(action.target)
    case 'scroll':
      return handlers.onScrollToElement(action.target)
    case 'click':
      return handlers.onClickElement(action.target)
    case 'fill':
      return handlers.onFillElement(action.target, action.value)
    case 'search':
      return openSearch(action.query, task)
  }
}

export function createStepExecutor(handlers: ActionHandlers): StepExecutor {
  return async function executeStep(
    action: ExecutableAction,
    task: DoingTask,
  ): Promise<{
    verification: ContextVerification
    events: ObservationEvent[]
    settle: SettleResult
  }> {
    const { result, before, after, verification, settle } = await withVerification(() =>
      performAction(action, handlers, task),
    )
    const enrichedVerification = enrichVerification(action, result, verification)
    return {
      verification: enrichedVerification,
      events: deriveObservationEvents(before, after, action, enrichedVerification),
      settle,
    }
  }
}
