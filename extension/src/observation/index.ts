import type { BuiAction } from '@/ai/buiAction'
import type { ContextVerification } from '@/types/browserContext'

import type { ObservationEvent } from './events'

export type { ObservationEvent } from './events'
export { deriveObservationEvents } from './events'

export type Observation = {
  succeeded: boolean
}

const GENERIC_VERIFICATION_KEYS = [
  'urlChanged',
  'titleChanged',
  'focusedElementChanged',
  'dialogsChanged',
  'contextChanged',
] as const

export function observeOutcome(
  action: BuiAction,
  verification: ContextVerification,
  events: ObservationEvent[],
): Observation {
  if (events.some((event) => event.type === 'TargetNotFound')) return { succeeded: false }

  if (action.type === 'fill') {
    return { succeeded: events.some((event) => event.type === 'FieldValueConfirmed') }
  }

  if (action.type === 'autofill') {
    const autofilled = events.find((event) => event.type === 'FieldsAutofilled')
    return { succeeded: autofilled?.type === 'FieldsAutofilled' && autofilled.count > 0 }
  }

  if (events.some((event) => event.type === 'ModalOpened' || event.type === 'ModalClosed')) {
    return { succeeded: true }
  }

  return { succeeded: GENERIC_VERIFICATION_KEYS.some((key) => verification[key]) }
}
