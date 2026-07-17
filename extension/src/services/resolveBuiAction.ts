import type { LastInteraction } from './aiProviders/lastInteraction'
import { requestAiAction } from './aiProviders/requestAiAction'
import { resolveLocalAction } from './buiAi'

export type { BuiAction } from './buiAi'
export type { LastInteraction } from './aiProviders/lastInteraction'

export async function resolveBuiAction(message: string, lastInteraction?: LastInteraction) {
  const aiAction = await requestAiAction(message, lastInteraction)
  return aiAction ?? (await resolveLocalAction(message))
}
