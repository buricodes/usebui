import { loadAiConfig } from './config'
import { createProviders, resolveAction, resolveCorrection } from './ProviderResolver'
import type { ActionResolution, CorrectionResolution } from './ProviderResolver'

export type { AIProvider } from './AIProvider'
export type { ActionResolution, CorrectionResolution } from './ProviderResolver'
export { BUI_CHAT_MESSAGE, BUI_CORRECT_MESSAGE } from './protocol'
export type { ChatMessageRequest, CorrectMessageRequest } from './protocol'

export async function resolveAiAction(message: string): Promise<ActionResolution> {
  return resolveAction(message, createProviders(loadAiConfig()))
}

export async function resolveAiCorrection(text: string): Promise<CorrectionResolution> {
  return resolveCorrection(text, createProviders(loadAiConfig()))
}
