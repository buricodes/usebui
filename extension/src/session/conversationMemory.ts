import { MAX_RECENT_TURNS } from '@/const/voice'

import type { TaskOutcome } from './lastInteraction'

export type ConversationExchange = { user: string; bui: string; page: string; did?: string[] }

export type ConversationMemory = {
  summary: string
  recentTurns: ConversationExchange[]
  lastTask?: TaskOutcome
}

export function mergeConversationMemory(
  previous: ConversationMemory | null,
  summary: string | undefined,
  exchange: ConversationExchange | null,
): ConversationMemory {
  const nextSummary = summary && summary.trim() !== '' ? summary : (previous?.summary ?? '')
  const previousTurns = previous?.recentTurns ?? []
  const nextTurns = exchange ? [...previousTurns, exchange].slice(-MAX_RECENT_TURNS) : previousTurns
  return { summary: nextSummary, recentTurns: nextTurns, lastTask: previous?.lastTask }
}

export function recordTaskOutcome(
  previous: ConversationMemory | null,
  user: string,
  note: string,
  lastTask?: TaskOutcome,
): ConversationMemory {
  const base = mergeConversationMemory(previous, undefined, null)
  const turns = [...base.recentTurns]
  const index = user ? turns.map((turn) => turn.user).lastIndexOf(user) : -1
  const turn = turns[index]
  if (turn) turns[index] = { ...turn, bui: `${turn.bui} ${note}`.trim() }
  return { ...base, recentTurns: turns, lastTask: lastTask ?? base.lastTask }
}
