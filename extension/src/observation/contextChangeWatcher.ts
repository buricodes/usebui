import { buildContextSnapshot } from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import { diffContextSnapshots } from '@/browser/context/diffContext'

import { toPageChanges } from './pageChangeLog'
import type { PageChange, PageChangeEntry } from './pageChangeLog'

const MAX_LOG_ENTRIES = 300
const DEBOUNCE_MS = 400
const MAX_WAIT_MS = 1500
const INTERACTION_EVENTS = ['click', 'input', 'change'] as const

export type WatcherHooks = {
  onChange?: () => void
  onAddressChange?: () => void
}

let baseline: ContextSnapshot | null = null
let changeLog: PageChangeEntry[] = []
let interactions: number[] = []
let lastAddress = ''
let hooks: WatcherHooks = {}
let startedAt = 0
let observer: MutationObserver | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let maxWaitTimer: ReturnType<typeof setTimeout> | null = null

function elapsed(): number {
  return Math.round(performance.now() - startedAt)
}

function currentAddress(): string {
  return `${window.location.pathname}${window.location.search}`
}

function handleInteraction() {
  interactions.push(elapsed())
  scheduleDiff()
}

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
  const before = baseline
  const after = buildContextSnapshot({ capLeaves: false })
  baseline = after
  if (currentAddress() !== lastAddress) {
    lastAddress = currentAddress()
    hooks.onAddressChange?.()
    return
  }
  const changes = diffContextSnapshots(before, after)
  if (changes.length === 0) return

  const atMs = elapsed()
  changeLog.push(
    ...changes.map((change) => {
      const element = (change.kind === 'removed' ? before : after).elements.get(change.node)
      return { atMs, change, element, stillOnPage: element?.isConnected }
    }),
  )
  if (changeLog.length > MAX_LOG_ENTRIES) changeLog = changeLog.slice(-MAX_LOG_ENTRIES)

  hooks.onChange?.()
  console.log(`[bui:pipeline] ${changes.length} change(s)`)
  console.table(changes.map((change) => ({ kind: change.kind, description: change.description })))
}

function scheduleDiff() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(runDiff, DEBOUNCE_MS)
  if (!maxWaitTimer) maxWaitTimer = setTimeout(runDiff, MAX_WAIT_MS)
}

export function startContextChangeWatcher(watcherHooks: WatcherHooks = {}): void {
  if (observer) stopContextChangeWatcher()
  hooks = watcherHooks

  baseline = buildContextSnapshot({ capLeaves: false })
  changeLog = []
  interactions = []
  lastAddress = currentAddress()
  startedAt = performance.now()

  observer = new MutationObserver(scheduleDiff)
  observer.observe(document.body, { childList: true, subtree: true, attributes: true })

  for (const type of INTERACTION_EVENTS) {
    document.addEventListener(type, handleInteraction, { capture: true, passive: true })
  }

  console.log('[bui:pipeline] window opened - watching for context changes')
}

export function currentPageChanges(): PageChange[] {
  return toPageChanges(changeLog, interactions)
}

export function stopContextChangeWatcher(): PageChange[] {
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

  for (const type of INTERACTION_EVENTS) {
    document.removeEventListener(type, handleInteraction, { capture: true })
  }

  baseline = null
  const captured = currentPageChanges()
  changeLog = []
  interactions = []
  hooks = {}

  console.log(`[bui:pipeline] window closed - ${captured.length} change(s) captured`)
  return captured
}
