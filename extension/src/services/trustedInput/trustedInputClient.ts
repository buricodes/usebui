import { trySend } from '@/messaging'

import { BUI_TRUSTED_INPUT_MESSAGE } from './protocol'
import type { TrustedInputResult, TrustedStep } from './protocol'

export async function sendTrustedInput(steps: TrustedStep[]): Promise<TrustedInputResult> {
  return (await trySend({ type: BUI_TRUSTED_INPUT_MESSAGE, steps })) ?? 'unavailable'
}
