import { buildContextSnapshot } from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import { diffContextSnapshots } from '@/browser/context/diffContext'
import type { ContextChange } from '@/browser/context/diffContext'

const MAX_LOG_ENTRIES = 50
const DEBOUNCE_MS = 400
const MAX_WAIT_MS = 1500

let baseline: ContextSnapshot | null = null
let changeLog: ContextChange[] = []
let observer: MutationObserver | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let maxWaitTimer: ReturnType<typeof setTimeout> | null = null
let eventHandler: (() => void) | null = null

function runDiff() {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (maxWaitTimer) {
    clearTimeout(maxWaitTimer)
    maxWaitTimer = null
  }

  if (!baseline) return
  const after = buildContextSnapshot({ capLeaves: false })
  const changes = diffContextSnapshots(baseline, after)
  baseline = after
  if (changes.length === 0) return

  changeLog.push(...changes)
  if (changeLog.length > MAX_LOG_ENTRIES) changeLog = changeLog.slice(-MAX_LOG_ENTRIES)

  console.log(`[bui:pipeline] ${changes.length} change(s)`)
  console.table(changes.map((c) => ({ kind: c.kind, description: c.description })))
}

function scheduleDiff() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(runDiff, DEBOUNCE_MS)
  if (!maxWaitTimer) maxWaitTimer = setTimeout(runDiff, MAX_WAIT_MS)
}

export function startContextChangeWatcher(): void {
  if (observer) stopContextChangeWatcher()

  baseline = buildContextSnapshot({ capLeaves: false })
  changeLog = []

  observer = new MutationObserver(scheduleDiff)
  observer.observe(document.body, { childList: true, subtree: true, attributes: true })

  eventHandler = scheduleDiff
  for (const type of ['click', 'input', 'change']) {
    document.addEventListener(type, eventHandler, { capture: true, passive: true })
  }

  console.log('[bui:pipeline] window opened - watching for context changes')
}

export function stopContextChangeWatcher(): ContextChange[] {
  observer?.disconnect()
  observer = null

  if (debounceTimer || maxWaitTimer) runDiff()
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (maxWaitTimer) {
    clearTimeout(maxWaitTimer)
    maxWaitTimer = null
  }

  if (eventHandler) {
    for (const type of ['click', 'input', 'change']) {
      document.removeEventListener(type, eventHandler, { capture: true })
    }
    eventHandler = null
  }

  baseline = null
  const captured = changeLog
  changeLog = []

  console.log(`[bui:pipeline] window closed - ${captured.length} change(s) captured`)
  return captured
}
