import { getBrowserContext } from '@/browser/context'
import { buildContextSnapshot } from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import { diffContextSnapshots } from '@/browser/context/diffContext'
import {
  startContextChangeWatcher,
  stopContextChangeWatcher,
} from '@/observation/contextChangeWatcher'

window.__buiGetBrowserContext = getBrowserContext

let pendingDiffSnapshot: ContextSnapshot | null = null

function logDiff(before: ContextSnapshot, after: ContextSnapshot, label: string) {
  const changes = diffContextSnapshots(before, after)
  if (changes.length === 0) {
    console.log(`[bui] ${label}: no changes detected`)
  } else {
    console.log(`[bui] ${label}: ${changes.length} change(s)`)
    console.table(changes.map((c) => ({ kind: c.kind, description: c.description })))
  }
  return changes
}

window.__buiDiffStart = () => {
  pendingDiffSnapshot = buildContextSnapshot()
  console.log('[bui] diff baseline captured')
}

window.__buiDiffCheck = () => {
  if (!pendingDiffSnapshot) {
    console.warn('[bui] call __buiDiffStart() first')
    return []
  }
  const after = buildContextSnapshot()
  const changes = logDiff(pendingDiffSnapshot, after, 'diff')
  pendingDiffSnapshot = after
  return changes
}

let watchBaseline: ContextSnapshot | null = null
let watchObserver: MutationObserver | null = null
let watchDebounceTimer: ReturnType<typeof setTimeout> | null = null
let watchMaxWaitTimer: ReturnType<typeof setTimeout> | null = null
let watchEventHandler: (() => void) | null = null

function runWatchDiff() {
  if (watchDebounceTimer) {
    clearTimeout(watchDebounceTimer)
    watchDebounceTimer = null
  }
  if (watchMaxWaitTimer) {
    clearTimeout(watchMaxWaitTimer)
    watchMaxWaitTimer = null
  }
  if (!watchBaseline) return
  const after = buildContextSnapshot()
  logDiff(watchBaseline, after, 'auto-diff')
  watchBaseline = after
}

function scheduleWatchDiff(debounceMs: number, maxWaitMs: number) {
  if (watchDebounceTimer) clearTimeout(watchDebounceTimer)
  watchDebounceTimer = setTimeout(runWatchDiff, debounceMs)
  if (!watchMaxWaitTimer) watchMaxWaitTimer = setTimeout(runWatchDiff, maxWaitMs)
}

window.__buiDiffWatch = (debounceMs = 400, maxWaitMs = 1500) => {
  if (watchObserver) {
    console.warn('[bui] already watching - call __buiDiffUnwatch() first')
    return
  }
  watchBaseline = buildContextSnapshot()
  watchObserver = new MutationObserver(() => scheduleWatchDiff(debounceMs, maxWaitMs))
  watchObserver.observe(document.body, { childList: true, subtree: true, attributes: true })

  watchEventHandler = () => scheduleWatchDiff(debounceMs, maxWaitMs)
  for (const type of ['click', 'input', 'change']) {
    document.addEventListener(type, watchEventHandler, { capture: true, passive: true })
  }
  console.log('[bui] auto-diff watching - changes will log automatically as they happen')
}

window.__buiDiffUnwatch = () => {
  watchObserver?.disconnect()
  watchObserver = null
  if (watchDebounceTimer) clearTimeout(watchDebounceTimer)
  if (watchMaxWaitTimer) clearTimeout(watchMaxWaitTimer)
  watchMaxWaitTimer = null
  if (watchEventHandler) {
    for (const type of ['click', 'input', 'change']) {
      document.removeEventListener(type, watchEventHandler, { capture: true })
    }
    watchEventHandler = null
  }
  watchBaseline = null
  console.log('[bui] auto-diff stopped')
}

window.__buiPipelineStart = () => {
  startContextChangeWatcher()
}

window.__buiPipelineStop = () => {
  return stopContextChangeWatcher()
}
