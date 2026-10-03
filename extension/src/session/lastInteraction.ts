import type { BuiAction } from '@/ai/buiAction'
import type { ObservationEvent } from '@/execution/outcome'
import type { ContextVerification } from '@/types/browserContext'

export type LastInteraction = {
  userRequest: string
  action: BuiAction
  verification: ContextVerification
  events: ObservationEvent[]
  contextChanges?: string[]
  tripwires?: string[]
  expected?: string
}

export type TaskOutcome = Partial<Omit<LastInteraction, 'userRequest' | 'expected'>> & {
  userRequest: string
  steps: string[]
  outcome: string
}

export function pageLoadedInteraction(userRequest: string, action: BuiAction): LastInteraction {
  return {
    userRequest,
    action,
    verification: {
      urlChanged: true,
      titleChanged: true,
      focusedElementChanged: false,
      dialogsChanged: false,
      contextChanged: true,
    },
    events: [],
    contextChanges: ['a new page loaded after this action'],
  }
}
