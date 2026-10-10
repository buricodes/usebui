import type { ConversationTurn, PanelCitation } from '@/types/api/models.generated'
import type { Citations, PanelSource } from '@/workspace/panelRun'
import type { PanelPart } from '@/workspace/parts/panelPart'

import type { ConversationMemory } from './conversationMemory'

const MAX_SAVED_CONVERSATIONS = 30
const MAX_SAVED_PANELS = 12
const MAX_SAVED_TURNS = 200

export type SavedPanel = {
  id: string
  goal: string
  at: number
  parts: PanelPart[]
  citations?: Citations
  web?: PanelCitation[]
  read?: PanelCitation[]
  source: PanelSource
}

export type SavedConversation = {
  id: string
  title: string
  host: string
  startedAt: number
  updatedAt: number
  summary: string
  turns: ConversationTurn[]
  panels: SavedPanel[]
}

type ConversationPage = { title: string; host: string }

export function startConversation(
  id: string,
  page: ConversationPage,
  now: number,
): SavedConversation {
  return { id, ...page, startedAt: now, updatedAt: now, summary: '', turns: [], panels: [] }
}

function sameTurn(a: ConversationTurn | undefined, b: ConversationTurn | undefined): boolean {
  return (
    a !== undefined && b !== undefined && a.user === b.user && a.bui === b.bui && a.page === b.page
  )
}

export function foldMemory(
  conversation: SavedConversation,
  memory: ConversationMemory,
  now: number,
): SavedConversation {
  const newest = memory.recentTurns[memory.recentTurns.length - 1]
  const isNew =
    newest !== undefined && !sameTurn(newest, conversation.turns[conversation.turns.length - 1])
  return {
    ...conversation,
    summary: memory.summary || conversation.summary,
    turns:
      isNew && newest
        ? [...conversation.turns, newest].slice(-MAX_SAVED_TURNS)
        : conversation.turns,
    updatedAt: isNew ? now : conversation.updatedAt,
  }
}

export function addPanel(conversation: SavedConversation, panel: SavedPanel): SavedConversation {
  const known = conversation.panels.some((saved) => saved.id === panel.id)
  const panels = known
    ? conversation.panels.map((saved) => (saved.id === panel.id ? panel : saved))
    : [...conversation.panels, panel].slice(-MAX_SAVED_PANELS)
  return {
    ...conversation,
    panels,
    updatedAt: Math.max(conversation.updatedAt, panel.at),
  }
}

export function upsertConversation(
  list: SavedConversation[],
  conversation: SavedConversation,
): SavedConversation[] {
  return [conversation, ...list.filter((saved) => saved.id !== conversation.id)]
    .filter((saved) => saved.turns.length > 0 || saved.panels.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_CONVERSATIONS)
}
