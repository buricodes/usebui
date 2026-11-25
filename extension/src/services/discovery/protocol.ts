import type { PageSnapshot } from '@/types/discovery'

export const BUI_DISCOVERY_WORKER_CHECK_MESSAGE = 'bui/discovery-worker-check'
export const BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE = 'bui/discovery-worker-snapshot'

export type WorkerKind = 'page' | null

export type DiscoveryWorkerCheckRequest = {
  type: typeof BUI_DISCOVERY_WORKER_CHECK_MESSAGE
}

export type DiscoveryWorkerSnapshotMessage = {
  type: typeof BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE
  snapshot: PageSnapshot | null
}
