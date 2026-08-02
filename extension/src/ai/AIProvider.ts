import type { ResolvedAction } from '@/ai/buiAction'
import type { BrowserContext } from '@/types/browserContext'

import type { LastInteraction } from '@/session/lastInteraction'

export type AIProvider = {
  getName: () => string
  isAvailable: () => Promise<boolean>
  resolveAction: (
    message: string,
    context: BrowserContext,
    lastInteraction?: LastInteraction,
    plan?: string[],
  ) => Promise<ResolvedAction | null>
  resolveCorrection: (text: string) => Promise<string | null>
}
