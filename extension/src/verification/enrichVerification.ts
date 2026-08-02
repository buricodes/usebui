import type { BuiAction } from '@/ai/resolveBuiAction'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { ContextVerification } from '@/types/browserContext'

export function enrichVerification(
  action: BuiAction,
  result: unknown,
  verification: ContextVerification,
): ContextVerification {
  if (action.type === 'fill') {
    const fillResult = result as FillResult
    return {
      ...verification,
      targetFound: fillResult.found,
      fieldValueConfirmed: fillResult.valueConfirmed,
    }
  }
  if (action.type === 'autofill') {
    return { ...verification, filledCount: result as number }
  }
  if (action.type === 'click' || action.type === 'point' || action.type === 'scroll') {
    return { ...verification, targetFound: result as boolean }
  }
  return verification
}
