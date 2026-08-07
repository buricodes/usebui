import type { BrowserContext } from '@/types/browserContext'

import { loadAiConfig } from './config'
import type { LastInteraction } from '@/session/lastInteraction'
import { createProviders, resolveAction } from './ProviderResolver'
import type { ActionResolution } from './ProviderResolver'

export type { AIProvider } from './AIProvider'
export type { ActionResolution } from './ProviderResolver'
export { BUI_CHAT_MESSAGE } from './protocol'
export type { ChatMessageRequest } from './protocol'
export type { LastInteraction } from '@/session/lastInteraction'

export async function resolveAiAction(
  message: string,
  context: BrowserContext,
  lastInteraction?: LastInteraction,
  plan?: string[],
): Promise<ActionResolution> {
  return resolveAction(message, context, lastInteraction, plan, createProviders(loadAiConfig()))
}
