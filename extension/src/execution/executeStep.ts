import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import { normalizeSearchInput } from '@/services/tabs/searchQuery'
import { withVerification } from '@/verification/withVerification'
import { enrichVerification } from '@/verification/enrichVerification'
import type { BuiAction } from '@/ai/resolveBuiAction'
import type { ContextVerification } from '@/types/browserContext'
import type { StepExecutor } from '@/execution/executionLoop'

export type ActionHandlers = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<{ found: boolean; valueConfirmed: boolean }>
  onAutofillFields: () => Promise<number>
}

function openSearch(query: string): Promise<boolean> {
  chrome.runtime.sendMessage({ type: BUI_OPEN_URL_MESSAGE, url: normalizeSearchInput(query) })
  return Promise.resolve(true)
}

function foundMessage(target: string, successMessage: string) {
  return (found: boolean) => (found ? successMessage : `I couldn't find "${target}" on this page.`)
}

async function performAction(action: BuiAction, handlers: ActionHandlers): Promise<unknown> {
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
      return openSearch(action.query)
    case 'reply':
      throw new Error('reply actions are not executable')
  }
}

function formatResultMessage(action: BuiAction, result: unknown): string {
  switch (action.type) {
    case 'point':
      return foundMessage(action.target, 'Found it.')(result as boolean)
    case 'scroll':
      return foundMessage(action.target, 'Scrolled there.')(result as boolean)
    case 'click':
      return foundMessage(action.target, 'Clicked it.')(result as boolean)
    case 'fill': {
      const { found, valueConfirmed } = result as { found: boolean; valueConfirmed: boolean }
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
    case 'reply':
      throw new Error('reply actions are not executable')
  }
}

export function createStepExecutor(handlers: ActionHandlers): StepExecutor {
  return async function executeStep(
    action: BuiAction,
  ): Promise<{ message: string; verification: ContextVerification }> {
    const { result, verification } = await withVerification(() => performAction(action, handlers))
    return {
      message: formatResultMessage(action, result),
      verification: enrichVerification(action, result, verification),
    }
  }
}
