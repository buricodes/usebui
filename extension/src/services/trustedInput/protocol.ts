export type TrustedInputResult = 'done' | 'cancelled' | 'unavailable' | 'blocked' | 'failed'

export const BUI_TRUSTED_INPUT_MESSAGE = 'bui/trusted-input'

export type ScreenPoint = { x: number; y: number }

export type MouseButton = 'left' | 'right'

export type TrustedStep =
  | { kind: 'selectAll' }
  | { kind: 'insertText'; text: string }
  | { kind: 'drag'; from: ScreenPoint; to: ScreenPoint }
  | { kind: 'click'; point: ScreenPoint; count?: number; button?: MouseButton }
  | { kind: 'move'; point: ScreenPoint }
  | { kind: 'wheel'; point: ScreenPoint; dy: number }
  | { kind: 'key'; key: string }
  | { kind: 'dragDrop'; from: ScreenPoint; to: ScreenPoint }

export type TrustedInputRequest = { type: typeof BUI_TRUSTED_INPUT_MESSAGE; steps: TrustedStep[] }
