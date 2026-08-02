import { observeOutcome } from '@/observation'
import type { ObservationEvent } from '@/observation'
import type { BuiAction } from '@/ai/buiAction'
import type { LastInteraction } from '@/session/lastInteraction'
import type { ContextVerification } from '@/types/browserContext'

function formatEvent(event: ObservationEvent): string {
  switch (event.type) {
    case 'ModalOpened':
      return `a dialog opened ("${event.label}")`
    case 'ModalClosed':
      return `a dialog closed ("${event.label}")`
    case 'TargetNotFound':
      return "the target didn't match anything on the page at all"
    case 'FieldValueConfirmed':
      return 'the field value was confirmed set'
    case 'FieldValueNotConfirmed':
      return 'the field value was NOT actually set'
    case 'FieldsAutofilled':
      return `${event.count} field(s) were autofilled`
  }
}

function describeOutcome(
  action: BuiAction,
  verification: ContextVerification,
  events: ObservationEvent[],
): string {
  const { succeeded } = observeOutcome(action, verification, events)
  const eventSummary = events.length > 0 ? events.map(formatEvent).join('; ') : null

  if (events.some((event) => event.type === 'TargetNotFound')) {
    return (
      `Observation: ${eventSummary}. Don't reuse that exact wording — look carefully at the ` +
      'current snapshot for text that appears there verbatim, or reconsider whether this is ' +
      'really the right next step.'
    )
  }

  if (action.type === 'fill' && !succeeded) {
    return (
      `Observation: ${eventSummary}. Do not assume the fill worked, and do not propose the exact ` +
      'same fill again. Try a different, more specific target, or check whether the field is ' +
      'actually fillable.'
    )
  }

  if (eventSummary) {
    return succeeded
      ? `Observation: ${eventSummary}. That action appeared to succeed — use the new dialog/page ` +
          'state above to decide the next step, do not just repeat the previous action.'
      : `Observation: ${eventSummary}. That action did not appear to meaningfully change the page ` +
          '— it likely targeted the wrong element. Do NOT propose that exact same action again.'
  }

  return succeeded
    ? `That action appeared to succeed (${JSON.stringify(verification)}).`
    : 'That action did not appear to change the page at all — it likely targeted the wrong element. ' +
        'Do NOT propose that exact same action again; choose a different, more specific target instead.'
}

export function formatLastInteraction(lastInteraction: LastInteraction): string {
  const { userRequest, action, verification, events } = lastInteraction

  return [
    `Previous request: "${userRequest}"`,
    `Previous action taken: ${JSON.stringify(action)}`,
    describeOutcome(action, verification, events),
  ].join('\n')
}

export function formatPlan(plan: string[]): string {
  return `Remaining steps after this one: ${plan.map((step) => `"${step}"`).join(', ')}.`
}
