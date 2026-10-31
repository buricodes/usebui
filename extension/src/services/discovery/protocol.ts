import type { DiscoveryUpdate, PageSnapshot } from '@/types/discovery'

export const BUI_DISCOVERY_START_MESSAGE = 'bui/discovery-start'
export const BUI_DISCOVERY_CANCEL_MESSAGE = 'bui/discovery-cancel'
export const BUI_DISCOVERY_EVENT_MESSAGE = 'bui/discovery-event'
export const BUI_DISCOVERY_PARSE_MESSAGE = 'bui/discovery-parse'

export type DiscoveryStartRequest = {
  type: typeof BUI_DISCOVERY_START_MESSAGE
  jobId: string
  goal: string
  synonyms: string[]
  start: PageSnapshot
}

export type DiscoveryCancelRequest = {
  type: typeof BUI_DISCOVERY_CANCEL_MESSAGE
  jobId: string
}

export type DiscoveryEventMessage = {
  type: typeof BUI_DISCOVERY_EVENT_MESSAGE
  update: DiscoveryUpdate
}

export type DiscoveryParseRequest = {
  type: typeof BUI_DISCOVERY_PARSE_MESSAGE
  jobId: string
  html: string
  url: string
}

export const BUI_DISCOVERY_WORKER_CHECK_MESSAGE = 'bui/discovery-worker-check'
export const BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE = 'bui/discovery-worker-snapshot'

export type WorkerKind = 'page' | 'task' | null

export type DiscoveryWorkerCheckRequest = {
  type: typeof BUI_DISCOVERY_WORKER_CHECK_MESSAGE
}

export type DiscoveryWorkerSnapshotMessage = {
  type: typeof BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE
  snapshot: PageSnapshot | null
}
