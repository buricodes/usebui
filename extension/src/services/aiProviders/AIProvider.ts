import type { BuiAction } from '@/services/buiAi'
import type { BrowserContext } from '@/types/browserContext'

export type AIProvider = {
  getName: () => string
  isAvailable: () => Promise<boolean>
  resolveAction: (message: string, context: BrowserContext) => Promise<BuiAction | null>
  resolveCorrection: (text: string) => Promise<string | null>
}
