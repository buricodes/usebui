import { PAGE_REQUEST_EVENT, readRequestSignal } from '@/const/pageRequests'

const LONG_REQUEST_MS = 5000

const inFlight = new Map<number, number>()

export function listenForPageRequests(): () => void {
  const onSignal = (event: Event) => {
    const signal = readRequestSignal((event as CustomEvent).detail)
    if (!signal) return
    if (signal.phase === 'start') inFlight.set(signal.id, performance.now())
    else inFlight.delete(signal.id)
  }
  window.addEventListener(PAGE_REQUEST_EVENT, onSignal)
  return () => window.removeEventListener(PAGE_REQUEST_EVENT, onSignal)
}

export function requestsStartedSince(since: number, now = performance.now()): number {
  let count = 0
  for (const [id, startedAt] of inFlight) {
    if (now - startedAt > LONG_REQUEST_MS) inFlight.delete(id)
    else if (startedAt >= since) count++
  }
  return count
}
