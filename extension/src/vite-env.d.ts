/// <reference types="vite/client" />

import type { TeachStep } from '@/ai/buiAction'
import type { BrowserContext } from '@/types/browserContext'

declare global {
  interface Window {
    __buiGetBrowserContext?: () => BrowserContext
    __buiTeach?: (steps: TeachStep[], closing?: string) => Promise<void>
  }
}
