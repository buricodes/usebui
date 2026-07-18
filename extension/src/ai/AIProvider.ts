import type { BuiAction } from '@/ai/localCommands'
import type { BrowserContext } from '@/types/browserContext'

import type { LastInteraction } from '@/session/lastInteraction'

export type AIProvider = {
  getName: () => string
  isAvailable: () => Promise<boolean>
  resolveAction: (
    message: string,
    context: BrowserContext,
    lastInteraction?: LastInteraction,
  ) => Promise<BuiAction | null>
  resolveCorrection: (text: string) => Promise<string | null>
}
