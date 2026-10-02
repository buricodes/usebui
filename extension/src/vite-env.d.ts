/// <reference types="vite/client" />

import type { BrowserContext } from '@/types/browserContext'
import type { ContextChange } from '@/browser/context/diffContext'
import type { PageChange } from '@/observation/pageChangeLog'

declare global {
  interface Window {
    __buiGetBrowserContext?: () => BrowserContext
    __buiDiffStart?: () => void
    __buiDiffCheck?: () => ContextChange[]
    __buiDiffWatch?: (debounceMs?: number, maxWaitMs?: number) => void
    __buiDiffUnwatch?: () => void
    __buiPipelineStart?: () => void
    __buiPipelineStop?: () => PageChange[]
  }
}
