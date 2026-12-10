import { isRecord } from '@/lib/backendError'
import { valuesOf } from '@/lib/valuesOf'
import type {
  ActAudio,
  ActEnd,
  ActError,
  ActEventName,
  ActKind,
  ActStep,
} from '@/types/api/models.generated'

type ServerActPayloads = {
  'act.step': ActStep
  'act.audio': ActAudio
  'act.error': ActError
  'act.end': ActEnd
}

type CoversEveryServerEvent<T extends Record<ActEventName, unknown>> = T

export type ActStreamEvent = {
  [E in keyof CoversEveryServerEvent<ServerActPayloads>]: { event: E; data: ServerActPayloads[E] }
}[ActEventName]

const ACT_KINDS = valuesOf<ActKind>({
  say: true,
  point: true,
  click: true,
  fill: true,
  press: true,
  scroll: true,
  open: true,
  wait: true,
  drag: true,
  hover: true,
  target: true,
  type: true,
  paste: true,
  back: true,
  forward: true,
  newtab: true,
  switchtab: true,
  closetab: true,
  helper: true,
  tell: true,
  stophelper: true,
  handoff: true,
  next: true,
  draw: true,
  done: true,
})

const CHECKS: Record<ActEventName, (data: Record<string, unknown>) => boolean> = {
  'act.step': (data) =>
    typeof data.index === 'number' && ACT_KINDS.some((kind) => kind === data.kind),
  'act.audio': (data) => typeof data.index === 'number' && typeof data.b64 === 'string',
  'act.error': (data) => typeof data.message === 'string',
  'act.end': (data) => typeof data.next === 'boolean',
}

function isActEventName(event: string): event is ActEventName {
  return event in CHECKS
}

export function parseActEvent(event: string, data: unknown): ActStreamEvent | null {
  if (!isActEventName(event) || !isRecord(data) || !CHECKS[event](data)) return null
  const payload: unknown = data
  return { event, data: payload } as ActStreamEvent
}
