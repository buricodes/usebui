import type { SavedConversation, SavedPanel } from '@/session/savedConversation'

import type { PanelView } from './panelRun'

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
