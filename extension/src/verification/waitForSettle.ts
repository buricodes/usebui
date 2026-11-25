import { isQuickPace } from '@/lib/pace'

import { requestsStartedSince } from './pageRequests'

const QUIET_MS = 400
const MIN_WAIT_MS = 150
const QUICK_QUIET_MS = 200
const QUICK_MIN_WAIT_MS = 100
const MAX_WAIT_MS = 1500
const BUSY_MAX_WAIT_MS = 4000
const NAVIGATION_QUIET_MS = 500
const NAVIGATION_MIN_WAIT_MS = 700
const NAVIGATION_MAX_WAIT_MS = 3000
const POLL_MS = 50
const NOISY_AFTER_CHANGES = 3
const REQUEST_LEAD_MS = 500
const REQUEST_MAX_WAIT_MS = 6000

const BUSY_SELECTOR =
  '[aria-busy="true"], progress:not([value]), [role="progressbar"]:not([aria-valuenow])'

function isShown(element: Element): boolean {
  return (
    element instanceof HTMLElement &&
    element.checkVisibility?.() !== false &&
    element.getClientRects().length > 0
  )
}

function busyMarkers(): Element[] {
  return Array.from(document.querySelectorAll(BUSY_SELECTOR)).filter(isShown)
}

export function isPageBusy(alreadyThere: Set<Element> = new Set()): boolean {
  return busyMarkers().some((marker) => !alreadyThere.has(marker))
}

function quietTracker(onChange: () => void): MutationObserver {
  const changes = new Map<Node, number>()
  return new MutationObserver((records) => {
    for (const record of records) {
      const count = (changes.get(record.target) ?? 0) + 1
      changes.set(record.target, count)
      if (count <= NOISY_AFTER_CHANGES) onChange()
    }
  })
}

export type SettleResult = { waitedMs: number; navigated: boolean; hitCeiling: boolean }

type Watch = {
  startedAt: number
  startUrl: string
  quiet: number
  minWait: number
  busyBefore: Set<Element>
  awaitChangeMs: number
}

function ceilingFor(navigated: boolean, busy: boolean, requests: boolean): number {
  const base = navigated ? NAVIGATION_MAX_WAIT_MS : busy ? BUSY_MAX_WAIT_MS : MAX_WAIT_MS
  return requests ? Math.max(base, REQUEST_MAX_WAIT_MS) : base
}

function check(watch: Watch, lastMutationAt: number, now: number) {
  const navigated = window.location.href !== watch.startUrl
  const unchanged = !navigated && lastMutationAt === watch.startedAt
  const elapsed = now - watch.startedAt
  const quietFor = now - lastMutationAt
  const busy = isPageBusy(watch.busyBefore)
  const requests = requestsStartedSince(watch.startedAt - REQUEST_LEAD_MS, now) > 0
  const quietEnough = navigated
    ? elapsed >= NAVIGATION_MIN_WAIT_MS &&
      quietFor >= NAVIGATION_QUIET_MS &&
      document.readyState === 'complete'
    : elapsed >= watch.minWait && quietFor >= watch.quiet
  const awaiting = unchanged && elapsed < watch.awaitChangeMs
  const settled = !busy && !requests && quietEnough && !awaiting
  return {
    navigated,
    elapsed,
    settled,
    done:
      settled || elapsed >= Math.max(ceilingFor(navigated, busy, requests), watch.awaitChangeMs),
  }
}

export function waitForSettle(startUrl: string, awaitChangeMs = 0): Promise<SettleResult> {
  const quick = isQuickPace()
  const watch: Watch = {
    awaitChangeMs,
    startedAt: performance.now(),
    startUrl,
    quiet: quick ? QUICK_QUIET_MS : QUIET_MS,
    minWait: quick ? QUICK_MIN_WAIT_MS : MIN_WAIT_MS,
    busyBefore: new Set(busyMarkers()),
  }
  let lastMutationAt = watch.startedAt

  return new Promise((resolve) => {
    const observer = quietTracker(() => {
      lastMutationAt = performance.now()
    })
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    })

    const timer = setInterval(() => {
      const state = check(watch, lastMutationAt, performance.now())
      if (!state.done) return
      clearInterval(timer)
      observer.disconnect()
      resolve({
        waitedMs: Math.round(state.elapsed),
        navigated: state.navigated,
        hitCeiling: !state.settled,
      })
    }, POLL_MS)
  })
}
