import { getBrowserContext } from '@/browser/context'
import { buildContextSnapshot } from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import { diffContextSnapshots } from '@/browser/context/diffContext'

// Runs in the MAIN world (see manifest.config.ts) so these globals live on the page's own
// window - the one DevTools' console already defaults to - instead of the isolated content
// script's separate world, which would otherwise require picking a growing "Bui / Extension"
// entry from the console's context dropdown after every reload.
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
let watchEventHandler: (() => void) | null = null

function scheduleWatchDiff(debounceMs: number) {
  if (watchDebounceTimer) clearTimeout(watchDebounceTimer)
  watchDebounceTimer = setTimeout(() => {
    if (!watchBaseline) return
    const after = buildContextSnapshot()
    logDiff(watchBaseline, after, 'auto-diff')
    watchBaseline = after
  }, debounceMs)
}

// Click/input/change also trigger a re-check, since a checkbox's .checked property (or other
// JS-only state) can change without any attribute mutation for MutationObserver to catch.
window.__buiDiffWatch = (debounceMs = 400) => {
  if (watchObserver) {
    console.warn('[bui] already watching - call __buiDiffUnwatch() first')
    return
  }
  watchBaseline = buildContextSnapshot()
  watchObserver = new MutationObserver(() => scheduleWatchDiff(debounceMs))
  watchObserver.observe(document.body, { childList: true, subtree: true, attributes: true })

  watchEventHandler = () => scheduleWatchDiff(debounceMs)
  for (const type of ['click', 'input', 'change']) {
    document.addEventListener(type, watchEventHandler, { capture: true, passive: true })
  }
  console.log('[bui] auto-diff watching - changes will log automatically as they happen')
}

window.__buiDiffUnwatch = () => {
  watchObserver?.disconnect()
  watchObserver = null
  if (watchDebounceTimer) clearTimeout(watchDebounceTimer)
  if (watchEventHandler) {
    for (const type of ['click', 'input', 'change']) {
      document.removeEventListener(type, watchEventHandler, { capture: true })
    }
    watchEventHandler = null
  }
  watchBaseline = null
  console.log('[bui] auto-diff stopped')
}
