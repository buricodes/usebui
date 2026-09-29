import {
  BUI_DISCOVERY_CANCEL_MESSAGE,
  BUI_DISCOVERY_EVENT_MESSAGE,
  BUI_DISCOVERY_PARSE_MESSAGE,
  BUI_DISCOVERY_START_MESSAGE,
} from '@/services/discovery/protocol'
import type {
  DiscoveryCancelRequest,
  DiscoveryEventMessage,
  DiscoveryParseRequest,
  DiscoveryStartRequest,
} from '@/services/discovery/protocol'
import { describeException, makeBackendError } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'
import type { PageSnapshot } from '@/types/discovery'

import { chooseMode, rememberedMode, rememberMode } from './acquisitionMode'
import type { AcquisitionMode } from './acquisitionMode'
import { fetchPage } from './fetchPage'
import { runDiscovery } from './runDiscovery'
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
  pushDebugLogs([
    `[discovery] ${origin} uses ${mode} mode (${fetched?.links.length ?? 0} of ${start.links.length} links without a tab)`,
  ])
  await rememberMode(origin, mode)
  return mode
}

async function startJob(tabId: number, request: DiscoveryStartRequest) {
  cancelJobForTab(tabId)
  const controller = new AbortController()
  const job: ActiveJob = { jobId: request.jobId, controller }
  activeJobs.set(tabId, job)

  const emit = (update: DiscoveryEventMessage['update']) => {
    const message: DiscoveryEventMessage = { type: BUI_DISCOVERY_EVENT_MESSAGE, update }
    chrome.tabs.sendMessage(tabId, message).catch(() => undefined)
  }

  const parse = async (html: string, url: string) => {
    const message: DiscoveryParseRequest = {
      type: BUI_DISCOVERY_PARSE_MESSAGE,
      jobId: request.jobId,
      html,
      url,
    }
    const snapshot = await chrome.tabs.sendMessage(tabId, message)
    return (snapshot as PageSnapshot | undefined) ?? null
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
      pushDebugLogs([`[discovery] job failed: ${describeException(error)}`])
      emit({
        jobId: request.jobId,
        goal: request.goal,
        status: 'failed',
        step: 0,
        pagesVisited: 0,
        linksDetected: 0,
        currentTitle: request.start.title,
        trail: [],
        lastLatencyMs: 0,
        totalCostUsd: 0,
        isTarget: 0,
        noneProbability: 0,
        choices: [],
        alternatives: [],
        elapsedMs: 0,
        error: makeBackendError('internal', { detail: describeException(error) }),
      })
    })
    .finally(() => {
      if (activeJobs.get(tabId) === job) activeJobs.delete(tabId)
      if (activeJobs.size === 0) closeWorkerWindow().catch(() => undefined)
    })
}

export function registerDiscoveryHandlers() {
  registerWorkerTabHandlers()

  chrome.runtime.onMessage.addListener((message: DiscoveryStartRequest, sender) => {
    if (message?.type !== BUI_DISCOVERY_START_MESSAGE) return undefined
    const tabId = sender.tab?.id
    if (tabId !== undefined) startJob(tabId, message)
    return undefined
  })

  chrome.runtime.onMessage.addListener((message: DiscoveryCancelRequest, sender) => {
    if (message?.type !== BUI_DISCOVERY_CANCEL_MESSAGE) return undefined
    const tabId = sender.tab?.id
    if (tabId !== undefined && activeJobs.get(tabId)?.jobId === message.jobId) {
      cancelJobForTab(tabId)
    }
    return undefined
  })

  chrome.tabs.onRemoved.addListener(cancelJobForTab)
}
