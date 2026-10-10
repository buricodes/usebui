import { useState } from 'react'

import type { SavedConversation } from '@/session/savedConversation'
import type { PanelView } from '@/workspace/panelRun'
import { viewsOfConversation } from '@/workspace/savedViews'

const lastId = (views: PanelView[]) => views[views.length - 1]?.id ?? null

export function usePanelBrowsing(liveViews: PanelView[]) {
  const [browsing, setBrowsing] = useState<PanelView[] | null>(null)
  const [browsingId, setBrowsingId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)

  function browse(views: PanelView[], id: string | null) {
    setBrowsing(views)
    setBrowsingId(id)
    setActiveId(lastId(views))
  }

  function showLive(id: string | null = lastId(liveViews)) {
    setBrowsing(null)
    setBrowsingId(null)
    setActiveId(id)
  }

  function openSaved(conversation: SavedConversation, panelId?: string) {
    browse(viewsOfConversation(conversation), conversation.id)
    if (panelId) setActiveId(panelId)
  }

  const views = browsing ?? liveViews
  return {
    views,
    activeId,
    browsingId,
    active: views.find((view) => view.id === activeId) ?? null,
    browse,
    openSaved,
    showLive,
    show: setActiveId,
  }
}
