import type { BuiAction } from '@/ai/buiAction'
import type { BrowserContext, ContextVerification } from '@/types/browserContext'

export type ObservationEvent =
  | { type: 'ModalOpened'; label: string }
  | { type: 'ModalClosed'; label: string }
  | { type: 'TargetNotFound' }
  | { type: 'FieldValueConfirmed' }
  | { type: 'FieldValueNotConfirmed' }
  | { type: 'FieldsAutofilled'; count: number }

export function deriveObservationEvents(
  before: BrowserContext,
  after: BrowserContext,
  action: BuiAction,
  verification: ContextVerification,
): ObservationEvent[] {
  const events: ObservationEvent[] = []

  if (
    before.activeDialog &&
    (!after.activeDialog || after.activeDialog.label !== before.activeDialog.label)
  ) {
    events.push({ type: 'ModalClosed', label: before.activeDialog.label })
  }
  if (
    after.activeDialog &&
    (!before.activeDialog || before.activeDialog.label !== after.activeDialog.label)
  ) {
    events.push({ type: 'ModalOpened', label: after.activeDialog.label })
  }

  if (verification.targetFound === false) events.push({ type: 'TargetNotFound' })

  if (action.type === 'fill') {
    if (verification.fieldValueConfirmed === true) events.push({ type: 'FieldValueConfirmed' })
    if (verification.fieldValueConfirmed === false) events.push({ type: 'FieldValueNotConfirmed' })
  }

  if (action.type === 'autofill' && typeof verification.filledCount === 'number') {
    events.push({ type: 'FieldsAutofilled', count: verification.filledCount })
  }

  return events
}
