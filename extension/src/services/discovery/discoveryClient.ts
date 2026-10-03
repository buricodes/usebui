import { extractPage } from '@/discovery/extractPage'
import { notify } from '@/messaging'

import { BUI_DISCOVERY_CANCEL_MESSAGE, BUI_DISCOVERY_START_MESSAGE } from './protocol'

export function startDiscovery(jobId: string, goal: string, synonyms: string[]) {
  notify({
    type: BUI_DISCOVERY_START_MESSAGE,
    jobId,
    goal,
    synonyms,
    start: extractPage(document, location.href),
  })
}

export function cancelDiscovery(jobId: string) {
  notify({ type: BUI_DISCOVERY_CANCEL_MESSAGE, jobId })
}
