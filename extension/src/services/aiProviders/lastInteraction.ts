import type { BuiAction } from '@/services/buiAi'
import type { ContextVerification } from '@/types/browserContext'

export type LastInteraction = {
  userRequest: string
  action: BuiAction
  verification: ContextVerification
}

export function formatLastInteraction(lastInteraction: LastInteraction): string {
  const { userRequest, action, verification } = lastInteraction
  const somethingChanged = Object.values(verification).some(Boolean)

  return [
    `Previous request: "${userRequest}"`,
    `Previous action taken: ${JSON.stringify(action)}`,
    somethingChanged
      ? `That action appeared to change the page (${JSON.stringify(verification)}).`
      : 'That action did not appear to change the page at all — it may have silently failed.',
  ].join('\n')
}
