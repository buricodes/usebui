import type { CursorMode } from './Cursor'

type CursorState = Record<
  'listening' | 'drawing' | 'speaking' | 'waiting' | 'thinking' | 'signedOut',
  boolean
>

const MODE_ORDER: [keyof CursorState, CursorMode][] = [
  ['listening', 'listening'],
  ['drawing', 'drawing'],
  ['speaking', 'speaking'],
  ['waiting', 'processing'],
  ['thinking', 'thinking'],
  ['signedOut', 'sleeping'],
]

export function cursorModeFor(state: CursorState): CursorMode {
  return MODE_ORDER.find(([flag]) => state[flag])?.[1] ?? 'pointer'
}
