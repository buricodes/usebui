const QUIET_MS = 400
const MIN_WAIT_MS = 150
const MAX_WAIT_MS = 1500
const NAVIGATION_QUIET_MS = 500
const NAVIGATION_MIN_WAIT_MS = 700
const NAVIGATION_MAX_WAIT_MS = 3000
const POLL_MS = 50

export type SettleResult = { waitedMs: number; navigated: boolean; hitCeiling: boolean }

export function waitForSettle(startUrl: string): Promise<SettleResult> {
  const startedAt = performance.now()
  let lastMutationAt = startedAt

  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      lastMutationAt = performance.now()
    })
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    })

    const timer = setInterval(() => {
      const now = performance.now()
      const navigated = window.location.href !== startUrl
      const elapsed = now - startedAt
      const quietFor = now - lastMutationAt
      const ceiling = navigated ? NAVIGATION_MAX_WAIT_MS : MAX_WAIT_MS
      const settled = navigated
        ? elapsed >= NAVIGATION_MIN_WAIT_MS &&
          quietFor >= NAVIGATION_QUIET_MS &&
          document.readyState === 'complete'
        : elapsed >= MIN_WAIT_MS && quietFor >= QUIET_MS
      const hitCeiling = elapsed >= ceiling
      if (!settled && !hitCeiling) return

      clearInterval(timer)
      observer.disconnect()
      resolve({ waitedMs: Math.round(elapsed), navigated, hitCeiling: hitCeiling && !settled })
    }, POLL_MS)
  })
}
