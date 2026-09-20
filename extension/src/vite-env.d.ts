/// <reference types="vite/client" />

import type { TeachStep } from '@/ai/buiAction'
import type { BrowserContext } from '@/types/browserContext'
import type { ContextChange } from '@/browser/context/diffContext'

declare global {
  interface Window {
    __buiGetBrowserContext?: () => BrowserContext
    __buiTeach?: (steps: TeachStep[], closing?: string) => Promise<void>
    __buiDiffStart?: () => void
    __buiDiffCheck?: () => ContextChange[]
    __buiDiffWatch?: (debounceMs?: number, maxWaitMs?: number) => void
    __buiDiffUnwatch?: () => void
    __buiPipelineStart?: () => void
    __buiPipelineStop?: () => ContextChange[]
  }
}
