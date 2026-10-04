import { isRecord, parseBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import type { CaptureMetadata } from '@/types/annotation'
import type {
  AnnotateDoneEvent,
  AnnotateEventName,
  AnnotateStepEvent,
} from '@/types/api/models.generated'

type ServerAnnotatePayloads = {
  step: AnnotateStepEvent
  done: AnnotateDoneEvent
  error: BackendError
}

type CoversEveryServerEvent<T extends Record<AnnotateEventName, unknown>> = T

type AnnotatePayloads = CoversEveryServerEvent<ServerAnnotatePayloads> & {
  capture: CaptureMetadata
}

export type AnnotateEvent = {
  [E in keyof AnnotatePayloads]: { event: E; data: AnnotatePayloads[E] }
}[keyof AnnotatePayloads]

export function parseAnnotateStreamEvent(event: string, data: unknown): AnnotateEvent | null {
  if (event === 'error') return { event, data: parseBackendError(data) }
  if ((event === 'step' || event === 'done') && isRecord(data)) {
    const payload: unknown = data
    return { event, data: payload } as AnnotateEvent
  }
  return null
}
