import type { CursorMode } from './Cursor'

type CursorState = Record<'listening' | 'drawing' | 'speaking' | 'waiting' | 'signedOut', boolean>

const MODE_ORDER: [keyof CursorState, CursorMode][] = [
  ['listening', 'listening'],
  ['drawing', 'drawing'],
  ['speaking', 'speaking'],
  ['waiting', 'processing'],
  ['signedOut', 'sleeping'],
]

export function cursorModeWith(fastLook: CursorMode | null, state: CursorState): CursorMode {
  return fastLook ?? cursorModeFor(state)
}

export function cursorModeFor(state: CursorState): CursorMode {
  return MODE_ORDER.find(([flag]) => state[flag])?.[1] ?? 'pointer'
}
