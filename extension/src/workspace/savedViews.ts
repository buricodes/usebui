import type { ConversationList } from '@/services/conversations/protocol'
import type { SavedConversation, SavedPanel } from '@/session/savedConversation'

import type { PanelView } from './panelRun'
import type { PanelTarget } from './panelShelf'
import { panelMarkdown } from './panelText'

export function savedPanelOf(view: PanelView, at: number): SavedPanel {
  return {
    id: view.id,
    goal: view.goal,
    at,
    parts: view.parts,
    citations: view.citations,
    web: view.web,
    read: view.read,
    source: view.source,
  }
}

export function viewsOfConversation(conversation: SavedConversation): PanelView[] {
  const base = { status: 'ready' as const, conversation: conversation.turns }
  if (conversation.panels.length === 0) {
    return [
      {
        ...base,
        id: `${conversation.id}-talk`,
        goal: conversation.title || 'Conversation',
        parts: [
          {
            kind: 'paragraph',
            text: 'No panels in this conversation yet. Press "Show conversation" to read what was said.',
          },
        ],
        citations: {},
        web: [],
        read: [],
        source: { title: conversation.title, host: conversation.host },
      },
    ]
  }
  return conversation.panels.map((panel) => ({
    ...base,
    ...panel,
    citations: panel.citations ?? {},
    web: panel.web ?? [],
    read: panel.read ?? [],
  }))
}

export type PanelChange = { id?: string; previous: string }

export function panelChangeFor(
  target: PanelTarget,
  liveViews: PanelView[],
  list: ConversationList,
): PanelChange | undefined {
  const panel =
    liveViews.find((view) => view.id === target.panelId) ??
    list.conversations
      .find((conversation) => conversation.id === target.conversationId)
      ?.panels.find((saved) => saved.id === target.panelId)
  if (!panel) return undefined
  const previous = panelMarkdown(panel.parts, panel.citations ?? {}, panel.web ?? [])
  return target.conversationId === list.currentId ? { id: panel.id, previous } : { previous }
}

type ReopenTarget =
  { kind: 'live' } | { kind: 'saved'; conversation: SavedConversation } | { kind: 'empty' }

export function reopenTarget(liveCount: number, saved: SavedConversation[]): ReopenTarget {
  if (liveCount > 0) return { kind: 'live' }
  const latest = saved.find((conversation) => conversation.panels.length > 0)
  return latest ? { kind: 'saved', conversation: latest } : { kind: 'empty' }
}

export function emptyView(host: string): PanelView {
  return {
    id: 'nothing-yet',
    goal: 'Nothing kept yet',
    parts: [
      {
        kind: 'paragraph',
        lead: true,
        text: 'Nothing here yet. Ask Bui for a summary, a table or a comparison and it lands in this panel, saved for later.',
      },
    ],
    citations: {},
    web: [],
    read: [],
    status: 'ready',
    source: { title: '', host },
    conversation: [],
  }
}
