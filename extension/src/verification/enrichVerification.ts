import type { BuiAction } from '@/ai/buiAction'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { ContextVerification } from '@/types/browserContext'
import { setsValue } from '@/execution/stepTypes'

export function enrichVerification(
  action: BuiAction,
  result: unknown,
  verification: ContextVerification,
): ContextVerification {
  if (setsValue(action)) {
    const fillResult = result as FillResult
    return {
      ...verification,
      targetFound: fillResult.found,
      fieldValueConfirmed: fillResult.valueConfirmed,
      trustedInput: fillResult.trustedInput,
    }
  }
  if (
    action.type === 'click' ||
    action.type === 'point' ||
    action.type === 'scroll' ||
    action.type === 'press' ||
    action.type === 'check' ||
    action.type === 'uncheck'
  ) {
    return { ...verification, targetFound: result as boolean }
  }
  return verification
}
