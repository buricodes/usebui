import { OFFLINE_REPLY } from '@/const/ai'
import type { LastInteraction } from '@/session/lastInteraction'
import { requestAiAction } from './requestAiAction'

export type { BuiAction, ResolvedAction, TeachStep } from './buiAction'
export type { LastInteraction } from '@/session/lastInteraction'

export async function resolveBuiAction(
  message: string,
  lastInteraction?: LastInteraction,
  plan?: string[],
) {
  const resolved = await requestAiAction(message, lastInteraction, plan)
  return resolved ?? { action: { type: 'reply' as const, text: OFFLINE_REPLY } }
}
