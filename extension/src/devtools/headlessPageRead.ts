import { readPage } from '@/browser/context/pageRead'
import type { PageRead } from '@/types/api/models.generated'

declare global {
  interface Window {
    __buiPageRead?: () => PageRead
  }
}

window.__buiPageRead = readPage
