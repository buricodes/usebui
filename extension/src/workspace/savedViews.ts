import type { ConversationList } from '@/services/conversations/protocol'
import type { SavedConversation, SavedPanel } from '@/session/savedConversation'

import type { PanelView } from './panelRun'
import type { PanelTarget } from './panelShelf'
import { panelMarkdown } from './panelText'

const MAX_LISTED_PANELS = 40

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

function viewOf(panel: SavedPanel): PanelView {
  return {
    id: panel.id,
    goal: panel.goal,
    parts: panel.parts,
    source: panel.source,
    status: 'ready',
    citations: panel.citations ?? {},
    web: panel.web ?? [],
    read: panel.read ?? [],
  }
}

export function allPanelViews(saved: SavedConversation[], live: PanelView[]): PanelView[] {
  const liveIds = new Set(live.map((view) => view.id))
  const kept = saved
    .flatMap((conversation) => conversation.panels)
    .filter((panel) => !liveIds.has(panel.id))
    .sort((a, b) => a.at - b.at)
    .map(viewOf)
  return [...kept, ...live].slice(-MAX_LISTED_PANELS)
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

export function emptyView(host: string): PanelView {
  return {
    id: 'nothing-yet',
    goal: 'Nothing here yet',
    parts: [
      {
        kind: 'paragraph',
        lead: true,
        text: 'Ask Bui for a summary, a table, a chart or a file to download and it lands here, one page for each.',
      },
    ],
    citations: {},
    web: [],
    read: [],
    status: 'ready',
    source: { title: '', host },
  }
}
