import { useEffect, useRef, useState } from 'react'

import { readPage } from '@/browser/context/pageRead'
import type { BackendError } from '@/lib/backendError'
import { listConversations, savePanel } from '@/services/conversations/conversationsClient'
import type { ConversationList } from '@/services/conversations/protocol'
import { loadConversationMemory } from '@/services/memory/memoryClient'
import { newPanelView, runPanel } from '@/workspace/panelRun'
import type { PanelRequest, PanelView } from '@/workspace/panelRun'
import type { PanelTarget } from '@/workspace/panelShelf'
import { panelChangeFor, savedPanelOf } from '@/workspace/savedViews'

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

async function panelStartFor(
  goal: string,
  liveViews: PanelView[],
  target?: PanelTarget,
): Promise<[PanelRequest, string | undefined]> {
  const change = target && panelChangeFor(target, liveViews, await listConversations())
  const memory = await loadConversationMemory()
  const request = {
    goal,
    page: readPage(),
    historySummary: memory?.summary || undefined,
    recentTurns: memory?.recentTurns ?? [],
    previous: change?.previous,
  }
  return [request, change?.id]
}

function useLatest<T>(value: T) {
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  return latest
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

function useOpenState() {
  const [isOpen, setIsOpen] = useState(false)
  const [raised, setRaised] = useState(0)
  const isOpenNow = useLatest(isOpen)
  const raise = () => {
    setIsOpen(true)
    setRaised((count) => count + 1)
  }
  return { isOpen, raised, isOpenNow, raise, close: () => setIsOpen(false) }
}

export function usePanel(showError: (error: BackendError) => void) {
  const [liveViews, setLiveViews] = useState<PanelView[]>([])
  const [saved, setSaved] = useState<ConversationList>(EMPTY_LIST)
  const { views, active, activeId, show } = usePanelBrowsing(liveViews, saved.conversations)
  const runs = useRunStops()
  const win = useOpenState()

  const refreshSaved = () => void listConversations().then(setSaved)

  function start(request: PanelRequest, id: string = crypto.randomUUID()) {
    const signal = runs.fresh(id)
    const view = newPanelView(id, request)
    setLiveViews((current) => placeView(current, view))
    show(view.id)
    win.raise()
    refreshSaved()
    const onReady = (done: PanelView) =>
      void savePanel(savedPanelOf(done, Date.now())).then(refreshSaved)
    const update = (next: PanelView) => setLiveViews((current) => replaceView(current, next))
    runPanel(view, request, { update, onReady, showError }, signal)
  }

  const open = async (goal: string, target?: PanelTarget) =>
    start(...(await panelStartFor(goal, liveViews, target)))

  async function showTarget(target: PanelTarget): Promise<boolean> {
    const list = await listConversations()
    setSaved(list)
    const known =
      liveViews.some((view) => view.id === target.panelId) ||
      list.conversations.some((entry) => entry.panels.some((panel) => panel.id === target.panelId))
    if (!known) return false
    show(target.panelId)
    win.raise()
    return true
  }

  async function reopen() {
    setSaved(await listConversations())
    show(null)
    win.raise()
  }

  return {
    views,
    active,
    isOpen: win.isOpen,
    raised: win.raised,
    open,
    show,
    regenerate: () => {
      const request = views.find((view) => view.id === activeId)?.request
      if (request && activeId) start(request, activeId)
    },
    dismiss: () => {
      runs.stopAll()
      win.close()
    },
    showTarget,
    ensureOpen: async () => (win.isOpenNow.current ? win.raise() : reopen()),
    toggle: () => {
      if (win.isOpen) win.close()
      else void reopen()
    },
  }
}
