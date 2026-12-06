import type { CursorMode } from '@/cursor/Cursor'
import type { ActTabEvent } from '@/services/act/protocol'

export type FastPhase =
  'idle' | 'listening' | 'thinking' | 'speaking' | 'acting' | 'waitingForUser' | 'paused'

type Base = 'idle' | 'thinking' | 'acting' | 'waitingForUser' | 'paused'

export type CursorState = {
  base: Base
  listening: boolean
  clip: { key: string; until: number } | null
  steps: number
  lastEventAt: number
}

export type CursorEvent =
  | { type: 'taskStart' }
  | { type: 'micStart' }
  | { type: 'micStop' }
  | { type: 'roundStart' }
  | { type: 'clipStart'; key: string; durationMs: number }
  | { type: 'clipEnd'; key: string }
  | { type: 'stepStart' }
  | { type: 'stepEnd' }
  | { type: 'targetShown' }
  | { type: 'targetCleared' }
  | { type: 'waiting' }
  | { type: 'hush' }
  | { type: 'takeover' }
  | { type: 'abort' }
  | { type: 'taskEnd' }
  | { type: 'hidden' }
  | { type: 'tick' }

export const CLIP_GRACE_MS = 1000
export const THINKING_LIMIT_MS = 30_000

export const IDLE_CURSOR: CursorState = {
  base: 'idle',
  listening: false,
  clip: null,
  steps: 0,
  lastEventAt: 0,
}

type Reducer = (state: CursorState, event: CursorEvent, now: number) => CursorState

const quiet = (state: CursorState): CursorState => ({ ...state, clip: null, steps: 0 })
const leaveThinking = (base: Base): Base => (base === 'thinking' ? 'acting' : base)

function clipStart(state: CursorState, event: CursorEvent, now: number): CursorState {
  if (event.type !== 'clipStart') return state
  const clip = { key: event.key, until: now + event.durationMs + CLIP_GRACE_MS }
  return { ...state, clip, base: leaveThinking(state.base) }
}

function clipEnd(state: CursorState, event: CursorEvent): CursorState {
  return event.type === 'clipEnd' && state.clip?.key === event.key
    ? { ...state, clip: null }
    : state
}

function tick(state: CursorState, _event: CursorEvent, now: number): CursorState {
  const clip = state.clip && now > state.clip.until ? null : state.clip
  const stale = state.base === 'thinking' && now - state.lastEventAt > THINKING_LIMIT_MS
  return { ...state, clip, base: stale ? 'idle' : state.base }
}

const REDUCERS: Record<CursorEvent['type'], Reducer> = {
  taskStart: (state) => ({ ...state, base: 'thinking', listening: false }),
  micStart: (state) => ({ ...quiet(state), listening: true }),
  micStop: (state) => ({ ...state, listening: false }),
  roundStart: (state) => ({ ...state, base: 'thinking' }),
  clipStart,
  clipEnd,
  stepStart: (state) => ({ ...state, steps: state.steps + 1, base: leaveThinking(state.base) }),
  stepEnd: (state) => ({ ...state, steps: Math.max(0, state.steps - 1) }),
  targetShown: (state) => ({ ...state, base: 'waitingForUser' }),
  targetCleared: (state) => ({
    ...state,
    base: state.base === 'waitingForUser' ? 'acting' : state.base,
  }),
  waiting: (state) => ({ ...state, base: 'waitingForUser', steps: 0 }),
  hush: (state) => ({ ...quiet(state), base: 'waitingForUser' }),
  takeover: (state) => ({ ...quiet(state), base: 'paused' }),
  abort: () => IDLE_CURSOR,
  taskEnd: (state) => ({ ...state, base: 'idle', steps: 0, listening: false }),
  hidden: (state) => quiet(state),
  tick,
}

export function reduceCursor(state: CursorState, event: CursorEvent, now: number): CursorState {
  const next = REDUCERS[event.type](state, event, now)
  return event.type === 'tick' ? next : { ...next, lastEventAt: now }
}

export function phaseOf(state: CursorState): FastPhase {
  if (state.listening) return 'listening'
  if (state.clip) return 'speaking'
  if (state.steps > 0) return 'acting'
  return state.base
}

const LOOKS: Record<FastPhase, CursorMode | null> = {
  idle: null,
  listening: 'listening',
  thinking: 'processing',
  speaking: 'speaking',
  acting: 'pointer',
  waitingForUser: 'pointer',
  paused: 'pointer',
}

export function cursorLook(state: CursorState): CursorMode | null {
  return LOOKS[phaseOf(state)]
}

export function createFastCursor(onLook: (look: CursorMode | null) => void, now: () => number) {
  let state = IDLE_CURSOR
  let look: CursorMode | null = null
  function send(event: CursorEvent) {
    state = reduceCursor(state, event, now())
    const next = cursorLook(state)
    if (next === look) return
    look = next
    onLook(next)
  }
  return { send, phase: () => phaseOf(state), look: () => look }
}

export type FastCursor = ReturnType<typeof createFastCursor>

const SPEAKING_FALLBACK_MS = 4000

export function cursorEventFor(message: ActTabEvent): CursorEvent | null {
  switch (message.event) {
    case 'round':
      return { type: 'roundStart' }
    case 'speaking':
      return message.on
        ? {
            type: 'clipStart',
            key: message.key,
            durationMs: message.durationMs ?? SPEAKING_FALLBACK_MS,
          }
        : { type: 'clipEnd', key: message.key }
    case 'phase':
      return message.phase === 'waiting' ? { type: 'waiting' } : null
    case 'clear-target':
      return { type: 'targetCleared' }
    case 'ended':
      return { type: 'taskEnd' }
    case 'caption':
      return null
  }
}
