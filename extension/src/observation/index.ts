import type { BuiAction } from '@/ai/localCommands'
import type { ContextVerification } from '@/types/browserContext'

export type Observation = {
  succeeded: boolean
}

export function observeOutcome(action: BuiAction, verification: ContextVerification): Observation {
  if (action.type === 'fill') {
    return { succeeded: verification.fieldValueConfirmed === true }
  }

  if (action.type === 'autofill') {
    return { succeeded: (verification.filledCount ?? 0) > 0 }
  }

  return { succeeded: Object.values(verification).some(Boolean) }
}
