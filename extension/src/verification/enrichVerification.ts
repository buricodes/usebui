import type { BuiAction } from '@/ai/resolveBuiAction'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { ContextVerification } from '@/types/browserContext'

export function enrichVerification(
  action: BuiAction,
  result: unknown,
  verification: ContextVerification,
): ContextVerification {
  if (action.type === 'fill') {
    return {
      ...verification,
      fieldValueConfirmed: (result as FillResult).valueConfirmed,
    }
  }
  if (action.type === 'autofill') {
    return { ...verification, filledCount: result as number }
  }
  return verification
}
