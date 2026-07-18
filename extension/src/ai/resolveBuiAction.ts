import type { LastInteraction } from '@/session/lastInteraction'
import { requestAiAction } from './requestAiAction'
import { resolveLocalAction } from './localCommands'

export type { BuiAction } from './localCommands'
export type { LastInteraction } from '@/session/lastInteraction'

export async function resolveBuiAction(message: string, lastInteraction?: LastInteraction) {
  const aiAction = await requestAiAction(message, lastInteraction)
  return aiAction ?? (await resolveLocalAction(message))
}
