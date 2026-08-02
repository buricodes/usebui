import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import { normalizeSearchInput } from '@/services/tabs/searchQuery'
import { withVerification } from '@/verification/withVerification'
import { enrichVerification } from '@/verification/enrichVerification'
import { deriveObservationEvents } from '@/observation'
import type { ObservationEvent } from '@/observation'
import type { BuiAction } from '@/ai/resolveBuiAction'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { TaskState } from '@/session/taskState'
import type { ContextVerification } from '@/types/browserContext'
import type { StepExecutor } from '@/execution/executionLoop'

export type ActionHandlers = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<FillResult>
  onAutofillFields: () => Promise<number>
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

function foundMessage(target: string, successMessage: string) {
  return (found: boolean) => (found ? successMessage : `I couldn't find "${target}" on this page.`)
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
    case 'autofill':
      return handlers.onAutofillFields()
    case 'search':
      return openSearch(action.query, task)
  }
}

function formatResultMessage(action: ExecutableAction, result: unknown): string {
  switch (action.type) {
    case 'point':
      return foundMessage(action.target, 'Found it.')(result as boolean)
    case 'scroll':
      return foundMessage(action.target, 'Scrolled there.')(result as boolean)
    case 'click':
      return foundMessage(action.target, 'Clicked it.')(result as boolean)
    case 'fill': {
      const { found, valueConfirmed } = result as FillResult
      if (!found) return `I couldn't find "${action.target}" on this page.`
      return valueConfirmed
        ? 'Done.'
        : `I tried filling "${action.target}", but it doesn't look like it took — can you check?`
    }
    case 'autofill': {
      const count = result as number
      return count > 0
        ? `Filled ${count} field${count === 1 ? '' : 's'}.`
        : 'Nothing empty to fill.'
    }
    case 'search':
      return 'Opened that in a new tab.'
  }
}

export function createStepExecutor(handlers: ActionHandlers): StepExecutor {
  return async function executeStep(
    action: ExecutableAction,
    task: TaskState,
  ): Promise<{ message: string; verification: ContextVerification; events: ObservationEvent[] }> {
    const { result, before, after, verification } = await withVerification(() =>
      performAction(action, handlers, task),
    )
    const enrichedVerification = enrichVerification(action, result, verification)
    return {
      message: formatResultMessage(action, result),
      verification: enrichedVerification,
      events: deriveObservationEvents(before, after, action, enrichedVerification),
    }
  }
}
