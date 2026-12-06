import type { PanelCitation } from '@/types/api/models.generated'
import type { Citations, PanelSource } from '@/workspace/panelRun'
import type { PanelPart } from '@/workspace/parts/panelPart'

const MAX_SAVED_CONVERSATIONS = 30
const MAX_SAVED_PANELS = 12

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
  panels: SavedPanel[]
}

type ConversationPage = { title: string; host: string }

export function startConversation(
  id: string,
  page: ConversationPage,
  now: number,
): SavedConversation {
  return { id, ...page, startedAt: now, updatedAt: now, panels: [] }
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

function keptFields(saved: SavedConversation): SavedConversation {
  const { id, title, host, startedAt, updatedAt, panels } = saved
  return { id, title, host, startedAt, updatedAt, panels }
}

export function keptConversations(list: SavedConversation[]): SavedConversation[] {
  return list
    .filter((saved) => saved.panels?.length > 0)
    .map(keptFields)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_CONVERSATIONS)
}

export function upsertConversation(
  list: SavedConversation[],
  conversation: SavedConversation,
): SavedConversation[] {
  return keptConversations([conversation, ...list.filter((saved) => saved.id !== conversation.id)])
}
