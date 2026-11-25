import { MAX_RECENT_TURNS } from '@/const/voice'
import type { ConversationTurn } from '@/types/api/models.generated'

export type { ConversationTurn }

export type ConversationMemory = {
  summary: string
  recentTurns: ConversationTurn[]
}

export function mergeConversationMemory(
  previous: ConversationMemory | null,
  exchange: ConversationTurn,
): ConversationMemory {
  const recentTurns = [...(previous?.recentTurns ?? []), exchange].slice(-MAX_RECENT_TURNS)
  return { summary: previous?.summary ?? '', recentTurns }
}
