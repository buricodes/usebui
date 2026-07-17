/// <reference types="vite/client" />

import type { BrowserContext } from '@/types/browserContext'

declare global {
  interface Window {
    __buiGetBrowserContext?: () => BrowserContext
  }
}
