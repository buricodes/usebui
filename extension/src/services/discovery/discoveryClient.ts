import { extractPage } from '@/discovery/extractPage'

import { BUI_DISCOVERY_CANCEL_MESSAGE, BUI_DISCOVERY_START_MESSAGE } from './protocol'
import type { DiscoveryCancelRequest, DiscoveryStartRequest } from './protocol'

export function startDiscovery(jobId: string, goal: string, synonyms: string[]) {
  const request: DiscoveryStartRequest = {
    type: BUI_DISCOVERY_START_MESSAGE,
    jobId,
    goal,
    synonyms,
    start: extractPage(document, location.href),
  }
  chrome.runtime.sendMessage(request)
}

export function cancelDiscovery(jobId: string) {
  const request: DiscoveryCancelRequest = { type: BUI_DISCOVERY_CANCEL_MESSAGE, jobId }
  chrome.runtime.sendMessage(request)
}
