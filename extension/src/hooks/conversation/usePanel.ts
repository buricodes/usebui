import { useCallback, useEffect, useState } from 'react'

import { readPage } from '@/browser/context/pageRead'
import type { BackendError } from '@/lib/backendError'
import { listConversations, savePanel } from '@/services/conversations/conversationsClient'
import type { ConversationList } from '@/services/conversations/protocol'
import { loadConversationMemory } from '@/services/memory/memoryClient'
import { newPanelView, runPanel } from '@/workspace/panelRun'
import type { PanelRequest, PanelView } from '@/workspace/panelRun'
import { savedPanelOf } from '@/workspace/savedViews'

import { usePanelBrowsing } from './usePanelBrowsing'

const MAX_LIVE_PANELS = 8
const EMPTY_LIST: ConversationList = { conversations: [], currentId: null }

function replaceView(views: PanelView[], next: PanelView): PanelView[] {
  return views.map((view) => (view.id === next.id ? next : view))
}

function placeView(views: PanelView[], next: PanelView): PanelView[] {
  if (views.some((view) => view.id === next.id)) return replaceView(views, next)
  return [...views, next].slice(-MAX_LIVE_PANELS)
}

async function panelRequestFor(goal: string): Promise<PanelRequest> {
  const memory = await loadConversationMemory()
  return {
    goal,
    page: readPage(),
    historySummary: memory?.summary || undefined,
    recentTurns: memory?.recentTurns ?? [],
  }
}

function runStops() {
  const stops = new Map<string, AbortController>()
  return {
    fresh(id: string) {
      stops.get(id)?.abort()
      const controller = new AbortController()
      stops.set(id, controller)
      return controller.signal
    },
    stopAll() {
      stops.forEach((controller) => controller.abort())
      stops.clear()
    },
  }
}

function useRunStops() {
  const [runs] = useState(runStops)
  useEffect(() => {
    window.addEventListener('pagehide', runs.stopAll)
    return () => window.removeEventListener('pagehide', runs.stopAll)
  }, [runs])
  return runs
}

export function usePanel(showError: (error: BackendError) => void) {
  const [liveViews, setLiveViews] = useState<PanelView[]>([])
  const [saved, setSaved] = useState<ConversationList>(EMPTY_LIST)
  const { views, active, activeId, show } = usePanelBrowsing(liveViews, saved.conversations)
  const runs = useRunStops()
  const [raised, setRaised] = useState(0)

  const refreshSaved = useCallback(() => void listConversations().then(setSaved), [])

  function start(request: PanelRequest, id: string = crypto.randomUUID()) {
    const signal = runs.fresh(id)
    const view = newPanelView(id, request)
    setLiveViews((current) => placeView(current, view))
    show(view.id)
    setRaised((count) => count + 1)
    refreshSaved()
    const onReady = (done: PanelView) =>
      void savePanel(savedPanelOf(done, Date.now())).then(refreshSaved)
    const update = (next: PanelView) => setLiveViews((current) => replaceView(current, next))
    runPanel(view, request, { update, onReady, showError }, signal)
  }

  const open = async (goal: string) => start(await panelRequestFor(goal))

  return {
    views,
    active,
    raised,
    open,
    show,
    regenerate: () => {
      const request = views.find((view) => view.id === activeId)?.request
      if (request && activeId) start(request, activeId)
    },
    refresh: refreshSaved,
    keep: (view: PanelView) => void savePanel(savedPanelOf(view, Date.now())).then(refreshSaved),
  }
}
