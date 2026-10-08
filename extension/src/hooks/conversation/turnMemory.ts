import { MAX_ANNOTATE_MEMORY_CHARS } from '@/const/voice'
import { describeDiscoveryForMemory } from '@/discovery/discoveryMemory'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { mergeConversationMemory, recordTaskOutcome } from '@/session/conversationMemory'
import type { DiscoveryUpdate } from '@/types/discovery'

import type { TurnActionContext } from './turnSession'

export async function rememberAnnotation(
  turn: TurnActionContext,
  narration: string[],
): Promise<void> {
  if (!turn.transcript || narration.length === 0) return
  await turn.memorySaved
  const bui = narration.join(' ').slice(0, MAX_ANNOTATE_MEMORY_CHARS)
  const exchange = turn.withActivity({ user: turn.transcript, bui, page: turn.pageTitle })
  await saveConversationMemory(
    mergeConversationMemory(await loadConversationMemory(), undefined, exchange),
  )
}

export async function rememberDiscovery(
  turn: TurnActionContext,
  update: DiscoveryUpdate,
): Promise<void> {
  const note = describeDiscoveryForMemory(update)
  if (!note || !turn.transcript) return
  await turn.memorySaved
  await saveConversationMemory(
    recordTaskOutcome(await loadConversationMemory(), turn.transcript, note),
  )
}
