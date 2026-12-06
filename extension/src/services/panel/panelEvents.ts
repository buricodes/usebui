import { isRecord, parseBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import type {
  PanelActivityEvent,
  PanelDoneEvent,
  PanelEventName,
  PanelPartEvent,
  PanelReadEvent,
  PanelStartEvent,
  PanelWebEvent,
} from '@/types/api/models.generated'

type ServerPanelPayloads = {
  activity: PanelActivityEvent
  web: PanelWebEvent
  read: PanelReadEvent
  start: PanelStartEvent
  delta: PanelPartEvent
  part: PanelPartEvent
  done: PanelDoneEvent
  error: BackendError
}

type CoversEveryServerEvent<T extends Record<PanelEventName, unknown>> = T

type PanelPayloads = CoversEveryServerEvent<ServerPanelPayloads>

export type PanelEvent = {
  [E in keyof PanelPayloads]: { event: E; data: PanelPayloads[E] }
}[keyof PanelPayloads]

const PAYLOAD_EVENTS = new Set(['activity', 'web', 'read', 'start', 'delta', 'part', 'done'])

export function parsePanelStreamEvent(event: string, data: unknown): PanelEvent | null {
  if (event === 'error') return { event, data: parseBackendError(data) }
  if (PAYLOAD_EVENTS.has(event) && isRecord(data)) {
    const payload: unknown = data
    return { event, data: payload } as PanelEvent
  }
  return null
}
