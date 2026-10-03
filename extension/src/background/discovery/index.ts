import { listenFromTab, notifyTab, sendToTab } from '@/messaging'
import {
  BUI_DISCOVERY_CANCEL_MESSAGE,
  BUI_DISCOVERY_EVENT_MESSAGE,
  BUI_DISCOVERY_PARSE_MESSAGE,
  BUI_DISCOVERY_START_MESSAGE,
} from '@/services/discovery/protocol'
import type {
  DiscoveryEventMessage,
  DiscoveryParseRequest,
  DiscoveryStartRequest,
} from '@/services/discovery/protocol'
import { errorFromCaught } from '@/lib/backendError'
import type { PageSnapshot } from '@/types/discovery'

import { chooseMode, rememberedMode, rememberMode } from './acquisitionMode'
import type { AcquisitionMode } from './acquisitionMode'
import { fetchPage } from './fetchPage'
import { initialUpdate, runDiscovery } from './runDiscovery'
import type { DiscoveryLimits } from './runDiscovery'
import { closeWorkerWindow, loadInWorkerTab, registerWorkerTabHandlers } from './workerTabs'

const LIMITS: Record<AcquisitionMode, DiscoveryLimits> = {
  fetch: { maxWorkers: 4, wallClockMs: 60_000 },
  tab: { maxWorkers: 3, wallClockMs: 60_000 },
}

type ActiveJob = { jobId: string; controller: AbortController }

const activeJobs = new Map<number, ActiveJob>()

function cancelJobForTab(tabId: number) {
  activeJobs.get(tabId)?.controller.abort()
  activeJobs.delete(tabId)
}

async function resolveMode(
  origin: string,
  start: PageSnapshot,
  parse: (html: string, url: string) => Promise<PageSnapshot | null>,
  signal: AbortSignal,
): Promise<AcquisitionMode> {
  const remembered = await rememberedMode(origin)
  if (remembered) return remembered
  const fetched = await fetchPage(start.url, origin, parse, signal)
  const mode = chooseMode(start, fetched)
  await rememberMode(origin, mode)
  return mode
}

async function startJob(tabId: number, request: DiscoveryStartRequest) {
  cancelJobForTab(tabId)
  const controller = new AbortController()
  const job: ActiveJob = { jobId: request.jobId, controller }
  activeJobs.set(tabId, job)

  const emit = (update: DiscoveryEventMessage['update']) => {
    notifyTab(tabId, { type: BUI_DISCOVERY_EVENT_MESSAGE, update })
  }

  const parse = async (html: string, url: string) => {
    const message: DiscoveryParseRequest = {
      type: BUI_DISCOVERY_PARSE_MESSAGE,
      jobId: request.jobId,
      html,
      url,
    }
    return (await sendToTab(tabId, message)) ?? null
  }

  const origin = new URL(request.start.url).origin
  const run = async () => {
    const mode = await resolveMode(origin, request.start, parse, controller.signal)
    await runDiscovery({
      jobId: request.jobId,
      goal: request.goal,
      synonyms: request.synonyms,
      start: request.start,
      emit,
      acquire:
        mode === 'tab'
          ? (url, signal) => loadInWorkerTab(url, origin, signal)
          : (url, signal) => fetchPage(url, origin, parse, signal),
      limits: LIMITS[mode],
      signal: controller.signal,
    })
  }

  run()
    .catch((error) => {
      emit({
        ...initialUpdate(request.jobId, request.goal, request.start.title, 0),
        status: 'failed',
        error: errorFromCaught('internal', error),
      })
    })
    .finally(() => {
      if (activeJobs.get(tabId) === job) activeJobs.delete(tabId)
      if (activeJobs.size === 0) closeWorkerWindow().catch(() => undefined)
    })
}

export function registerDiscoveryHandlers() {
  registerWorkerTabHandlers()

  listenFromTab(BUI_DISCOVERY_START_MESSAGE, (message, tabId) => {
    void startJob(tabId, message)
    return undefined
  })

  listenFromTab(BUI_DISCOVERY_CANCEL_MESSAGE, (message, tabId) => {
    if (activeJobs.get(tabId)?.jobId === message.jobId) cancelJobForTab(tabId)
    return undefined
  })

  chrome.tabs.onRemoved.addListener(cancelJobForTab)
}
