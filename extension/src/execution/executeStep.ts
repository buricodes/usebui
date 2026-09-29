import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import { normalizeSearchInput } from '@/services/tabs/searchQuery'
import { withVerification } from '@/verification/withVerification'
import { enrichVerification } from '@/verification/enrichVerification'
import type { SettleResult } from '@/verification/waitForSettle'
import { deriveObservationEvents } from '@/observation'
import type { ObservationEvent } from '@/observation'
import type { BuiAction } from '@/ai/buiAction'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { TaskState } from '@/session/taskState'
import type { ContextVerification } from '@/types/browserContext'
import type { StepExecutor } from '@/execution/executionLoop'

export type ActionHandlers = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<FillResult>
}

type ExecutableAction = Exclude<BuiAction, { type: 'reply' }>

function openSearch(query: string, task: TaskState): Promise<boolean> {
  chrome.runtime.sendMessage({
    type: BUI_OPEN_URL_MESSAGE,
    url: normalizeSearchInput(query),
    task,
  })
  return Promise.resolve(true)
}

async function performAction(
  action: ExecutableAction,
  handlers: ActionHandlers,
  task: TaskState,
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
    task: TaskState,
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
