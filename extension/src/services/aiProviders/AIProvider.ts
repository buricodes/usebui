import type { BuiAction } from '@/services/buiAi'

export type AIProvider = {
  getName: () => string
  isAvailable: () => Promise<boolean>
  resolveAction: (message: string) => Promise<BuiAction | null>
  resolveCorrection: (text: string) => Promise<string | null>
}
