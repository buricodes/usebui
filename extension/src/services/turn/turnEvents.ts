import { isRecord } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { valuesOf } from '@/lib/valuesOf'
import type {
  AcknowledgmentEvent,
  ActionEvent,
  AudioChunkEvent,
  DoneEvent,
  ErrorEvent,
  ReplySentenceEvent,
  TranscriptEvent,
  TurnEventName,
} from '@/types/api/models.generated'

type ServerTurnPayloads = {
  'transcript.final': TranscriptEvent
  acknowledgment: AcknowledgmentEvent
  'reply.sentence': ReplySentenceEvent
  'audio.chunk': AudioChunkEvent
  action: ActionEvent
  error: ErrorEvent
  done: DoneEvent
}

type CoversEveryServerEvent<T extends Record<TurnEventName, unknown>> = T

type TurnPayloads = CoversEveryServerEvent<ServerTurnPayloads> & {
  'turn.failed': BackendError
  'turn.cancelled': null
}

export type TurnEvent = {
  [E in keyof TurnPayloads]: { event: E; data: TurnPayloads[E] }
}[keyof TurnPayloads]

const SERVER_TURN_EVENTS = valuesOf<TurnEventName>({
  'transcript.final': true,
  acknowledgment: true,
  'reply.sentence': true,
  'audio.chunk': true,
  action: true,
  error: true,
  done: true,
})

function isServerTurnEvent(event: string): event is TurnEventName {
  return (SERVER_TURN_EVENTS as string[]).includes(event)
}

export function parseTurnEvent(event: string, data: unknown): TurnEvent | null {
  if (!isServerTurnEvent(event) || !isRecord(data)) return null
  const payload: unknown = data
  return { event, data: payload } as TurnEvent
}
