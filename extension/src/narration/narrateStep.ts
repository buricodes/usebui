import type { BuiAction } from '@/ai/buiAction'
import type { ExecutionStep } from '@/execution/executionLoop'
import type { ObservationEvent } from '@/observation'
import type { ContextVerification } from '@/types/browserContext'

export type NarratedMessage = {
  chat?: string
  speech?: string
}

function both(text: string): NarratedMessage {
  return { chat: text, speech: text }
}

function describeAction(
  action: BuiAction,
  verification: ContextVerification,
  events: ObservationEvent[],
): string {
  const modalOpened = events.find((event) => event.type === 'ModalOpened')
  if (modalOpened) return `That opened "${modalOpened.label}".`

  switch (action.type) {
    case 'point':
      return verification.targetFound
        ? 'Found it.'
        : `I couldn't find "${action.target}" on this page.`
    case 'scroll':
      return verification.targetFound
        ? 'Scrolled there.'
        : `I couldn't find "${action.target}" on this page.`
    case 'click':
      return verification.targetFound
        ? 'Clicked it.'
        : `I couldn't find "${action.target}" on this page.`
    case 'fill': {
      if (!verification.targetFound) return `I couldn't find "${action.target}" on this page.`
      return verification.fieldValueConfirmed
        ? "Done — that's updated, you're good to go."
        : `I tried filling "${action.target}", but it doesn't look like it took — can you check?`
    }
    case 'autofill': {
      const count = verification.filledCount ?? 0
      return count > 0
        ? `Filled ${count} field${count === 1 ? '' : 's'}.`
        : 'Nothing empty to fill.'
    }
    case 'search':
      return 'Opened that in a new tab.'
    case 'reply':
      return action.text
    case 'teach':
      // INFO: unreachable in practice — teach actions exit the execution loop before reaching
      // executeStep/narrateStep, but the switch must stay exhaustive over BuiAction.
      return "Let's walk through it."
  }
}

// INFO: falls back to the pre-Narrator generic phrasing when no observation event explains why.
function describeStuck(events: ObservationEvent[]): string {
  if (events.some((event) => event.type === 'TargetNotFound')) {
    return "I couldn't find that on the page at all — could you point me at it more specifically?"
  }
  return 'I tried that and nothing happened — could you point me at the exact button or field?'
}

export function narrateStep(step: ExecutionStep): NarratedMessage | null {
  switch (step.kind) {
    case 'reply':
      return both(step.action.text)
    case 'action':
      return both(describeAction(step.action, step.verification, step.events))
    case 'capped':
      return both("I've taken a few steps already — let me know if you'd like me to keep going.")
    case 'stuck':
      return both(describeStuck(step.events))
    case 'already-done':
      return both("Looks like that's already done!")
    case 'error':
      return both('Something went wrong trying to do that.')
  }
}
