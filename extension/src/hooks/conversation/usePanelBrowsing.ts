import { useState } from 'react'

import type { SavedConversation } from '@/session/savedConversation'
import type { PanelView } from '@/workspace/panelRun'
import { allPanelViews, emptyView } from '@/workspace/savedViews'

export function usePanelBrowsing(liveViews: PanelView[], saved: SavedConversation[]) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const listed = allPanelViews(saved, liveViews)
  const views = listed.length > 0 ? listed : [emptyView(location.hostname)]
  const active = views.find((view) => view.id === activeId) ?? views[views.length - 1]
  return {
    views: listed,
    activeId: active?.id ?? null,
    active: active ?? null,
    show: (id: string | null) => setActiveId(id),
  }
}
