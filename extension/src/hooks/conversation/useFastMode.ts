import { useEffect, useState } from 'react'

import type { CursorMode } from '@/cursor/Cursor'
import { listen } from '@/messaging'
import { loadConversationMemory } from '@/services/memory/memoryClient'
import type { Gesture } from '@/types/api/models.generated'
import {
  abortFastTask,
  pauseFastTask,
  reportTargetClick,
  startFastTask,
} from '@/services/act/actClient'
import {
  BUI_ACT_CAPTURE_MESSAGE,
  BUI_ACT_EVENT_MESSAGE,
  BUI_ACT_HIDE_MESSAGE,
  BUI_ACT_READY_MESSAGE,
  BUI_ACT_SHOW_MESSAGE,
  BUI_ACT_STEP_MESSAGE,
} from '@/services/act/protocol'

import { watchStaleMarks } from '@/execution/fast/staleMarks'

import { WATCHED_INPUT } from './fastInput'
import { createFastMode } from './fastMode'
import type { FastMode, FastModeDeps } from './fastMode'

const WATCH = { capture: true, passive: true }
const TICK_MS = 500

type UseFastModeDeps = Pick<
  FastModeDeps,
  'actions' | 'trace' | 'onStarted' | 'onHandoff' | 'onFailed'
> & { gestures: () => Promise<Gesture[]> }

function forwardingFastMode(initial: UseFastModeDeps) {
  const latest = {
    deps: initial,
    onLook: null as ((look: CursorMode | null) => void) | null,
  }
  const fast = createFastMode({
    actions: () => latest.deps.actions(),
    trace: (points, durationMs) => latest.deps.trace(points, durationMs),
    startTask: async (words, activity) => {
      const memory = await loadConversationMemory()
      const gestures = await latest.deps.gestures()
      return startFastTask(words, { recentTurns: memory?.recentTurns, gestures, activity })
    },
    abortTask: abortFastTask,
    pauseTask: pauseFastTask,
    targetClicked: reportTargetClick,
    onLook: (look) => latest.onLook?.(look),
    onStarted: () => latest.deps.onStarted(),
    onHandoff: (transcript, kind) => latest.deps.onHandoff(transcript, kind),
    onFailed: (error) => latest.deps.onFailed(error),
  })
  return {
    fast,
    follow: (deps: UseFastModeDeps) => (latest.deps = deps),
    setOnLook: (onLook: (look: CursorMode | null) => void) => (latest.onLook = onLook),
  }
}

function listenToTab(fast: FastMode): () => void {
  const stops = [
    listen(BUI_ACT_READY_MESSAGE, () => true),
    listen(BUI_ACT_STEP_MESSAGE, (message) => fast.runStep(message)),
    listen(BUI_ACT_CAPTURE_MESSAGE, (message) => fast.capture(message)),
    listen(BUI_ACT_EVENT_MESSAGE, (message) => void fast.handle(message)),
    listen(BUI_ACT_HIDE_MESSAGE, () => fast.hide()),
    listen(BUI_ACT_SHOW_MESSAGE, () => void fast.show()),
  ]
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') fast.onHidden()
  }
  const ticker = setInterval(fast.tick, TICK_MS)
  const stopStaleWatch = watchStaleMarks()
  window.addEventListener('keydown', fast.onKey, { capture: true })
  WATCHED_INPUT.forEach((type) => window.addEventListener(type, fast.onInput, WATCH))
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    stops.forEach((stop) => stop())
    clearInterval(ticker)
    stopStaleWatch()
    window.removeEventListener('keydown', fast.onKey, { capture: true })
    WATCHED_INPUT.forEach((type) => window.removeEventListener(type, fast.onInput, WATCH))
    document.removeEventListener('visibilitychange', onVisibility)
  }
}

export function useFastMode(deps: UseFastModeDeps): FastMode & { cursorLook: CursorMode | null } {
  const [{ fast, follow, setOnLook }] = useState(() => forwardingFastMode(deps))
  const [cursorLook, setCursorLook] = useState<CursorMode | null>(null)

  useEffect(() => {
    follow(deps)
  })

  useEffect(() => {
    setOnLook(setCursorLook)
  }, [setOnLook])

  useEffect(() => listenToTab(fast), [fast])

  return { ...fast, cursorLook }
}
