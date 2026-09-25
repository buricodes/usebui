import { extractPage } from '@/discovery/extractPage'
import {
  BUI_DISCOVERY_WORKER_CHECK_MESSAGE,
  BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE,
} from '@/services/discovery/protocol'
import type {
  DiscoveryWorkerCheckRequest,
  DiscoveryWorkerSnapshotMessage,
} from '@/services/discovery/protocol'

const QUIET_MS = 400
const MAX_WAIT_MS = 6_000
const MIN_LINKS = 3

export async function isDiscoveryWorkerTab(): Promise<boolean> {
  try {
    const request: DiscoveryWorkerCheckRequest = { type: BUI_DISCOVERY_WORKER_CHECK_MESSAGE }
    return (await chrome.runtime.sendMessage(request)) === true
  } catch {
    return false
  }
}

function waitForSettledPage(): Promise<void> {
  const startedAt = Date.now()
  return new Promise((resolve) => {
    let quietTimer: ReturnType<typeof setTimeout> | undefined
    const done = () => {
      observer.disconnect()
      clearTimeout(quietTimer)
      clearTimeout(capTimer)
      resolve()
    }
    const checkQuiet = () => {
      const hasContent = document.querySelectorAll('a[href]').length >= MIN_LINKS
      if (hasContent || Date.now() - startedAt >= MAX_WAIT_MS) done()
      else quietTimer = setTimeout(checkQuiet, QUIET_MS)
    }
    const observer = new MutationObserver(() => {
      clearTimeout(quietTimer)
      quietTimer = setTimeout(checkQuiet, QUIET_MS)
    })
    observer.observe(document.documentElement, { childList: true, subtree: true })
    const capTimer = setTimeout(done, MAX_WAIT_MS)
    quietTimer = setTimeout(checkQuiet, QUIET_MS)
  })
}

export async function runDiscoveryWorker() {
  await waitForSettledPage()
  const isLoginPage = document.querySelector('input[type="password"]') !== null
  const message: DiscoveryWorkerSnapshotMessage = {
    type: BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE,
    snapshot: isLoginPage ? null : extractPage(document, location.href),
  }
  chrome.runtime.sendMessage(message)
}
