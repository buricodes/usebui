import type { BuiAction } from '@/ai/localCommands'
import { observeOutcome } from '@/observation'
import type { ContextVerification } from '@/types/browserContext'

export type LastInteraction = {
  userRequest: string
  action: BuiAction
  verification: ContextVerification
}

function describeOutcome(action: BuiAction, verification: ContextVerification): string {
  const { succeeded } = observeOutcome(action, verification)

  if (action.type === 'fill' && !succeeded) {
    return "That fill did NOT actually set the field's value — do not assume it worked, and do not " +
      'propose the exact same fill again. Try a different, more specific target, or check whether ' +
      'the field is actually fillable.'
  }

  return succeeded
    ? `That action appeared to succeed (${JSON.stringify(verification)}).`
    : 'That action did not appear to change the page at all — it likely targeted the wrong element. ' +
        'Do NOT propose that exact same action again; choose a different, more specific target instead.'
}

export function formatLastInteraction(lastInteraction: LastInteraction): string {
  const { userRequest, action, verification } = lastInteraction

  return [
    `Previous request: "${userRequest}"`,
    `Previous action taken: ${JSON.stringify(action)}`,
    describeOutcome(action, verification),
  ].join('\n')
}
