import type { TrustedInputResult } from '@/types/api/models.generated'

export type { TrustedInputResult }

export const BUI_TRUSTED_INPUT_MESSAGE = 'bui/trusted-input'

export type ScreenPoint = { x: number; y: number }

export type TrustedStep =
  | { kind: 'selectAll' }
  | { kind: 'insertText'; text: string }
  | { kind: 'drag'; from: ScreenPoint; to: ScreenPoint }

export type TrustedInputRequest = { type: typeof BUI_TRUSTED_INPUT_MESSAGE; steps: TrustedStep[] }
