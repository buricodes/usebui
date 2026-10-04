import { findDialogNode } from '@/browser/context'
import type { BuiAction } from '@/ai/buiAction'
import type { BrowserContext, ContextVerification } from '@/types/browserContext'
import { setsValue } from '@/execution/stepTypes'

export type ObservationEvent =
  | { type: 'ModalOpened'; label: string }
  | { type: 'ModalClosed'; label: string }
  | { type: 'TargetNotFound' }
  | { type: 'FieldValueConfirmed' }
  | { type: 'FieldValueNotConfirmed' }

export function deriveObservationEvents(
  before: BrowserContext,
  after: BrowserContext,
  action: BuiAction,
  verification: ContextVerification,
): ObservationEvent[] {
  const events: ObservationEvent[] = []
  const beforeDialog = findDialogNode(before.tree)
  const afterDialog = findDialogNode(after.tree)

  if (beforeDialog?.name && (!afterDialog || afterDialog.name !== beforeDialog.name)) {
    events.push({ type: 'ModalClosed', label: beforeDialog.name })
  }
  if (afterDialog?.name && (!beforeDialog || beforeDialog.name !== afterDialog.name)) {
    events.push({ type: 'ModalOpened', label: afterDialog.name })
  }

  if (verification.targetFound === false) events.push({ type: 'TargetNotFound' })

  if (setsValue(action)) {
    if (verification.fieldValueConfirmed === true) events.push({ type: 'FieldValueConfirmed' })
    if (verification.fieldValueConfirmed === false) events.push({ type: 'FieldValueNotConfirmed' })
  }

  return events
}
