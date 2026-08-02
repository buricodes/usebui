import type { BrowserContext } from '@/types/browserContext'

import { loadAiConfig } from './config'
import type { LastInteraction } from '@/session/lastInteraction'
import { createProviders, resolveAction, resolveCorrection } from './ProviderResolver'
import type { ActionResolution, CorrectionResolution } from './ProviderResolver'

export type { AIProvider } from './AIProvider'
export type { ActionResolution, CorrectionResolution } from './ProviderResolver'
export { BUI_CHAT_MESSAGE, BUI_CORRECT_MESSAGE } from './protocol'
export type { ChatMessageRequest, CorrectMessageRequest } from './protocol'
export type { LastInteraction } from '@/session/lastInteraction'

export async function resolveAiAction(
  message: string,
  context: BrowserContext,
  lastInteraction?: LastInteraction,
  plan?: string[],
): Promise<ActionResolution> {
  return resolveAction(message, context, lastInteraction, plan, createProviders(loadAiConfig()))
}

export async function resolveAiCorrection(text: string): Promise<CorrectionResolution> {
  return resolveCorrection(text, createProviders(loadAiConfig()))
}
