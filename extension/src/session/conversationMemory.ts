import { MAX_RECENT_TURNS } from '@/const/voice'

export type ConversationExchange = { user: string; bui: string; page: string }

export type ConversationMemory = {
  summary: string
  recentTurns: ConversationExchange[]
}

export function mergeConversationMemory(
  previous: ConversationMemory | null,
  summary: string | undefined,
  exchange: ConversationExchange | null,
): ConversationMemory {
  const nextSummary = summary && summary.trim() !== '' ? summary : (previous?.summary ?? '')
  const previousTurns = previous?.recentTurns ?? []
  const nextTurns = exchange ? [...previousTurns, exchange].slice(-MAX_RECENT_TURNS) : previousTurns
  return { summary: nextSummary, recentTurns: nextTurns }
}
