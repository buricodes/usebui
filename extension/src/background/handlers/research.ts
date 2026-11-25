import { isSafeToRead } from '@/discovery/urls'
import { listen } from '@/messaging'
import { BUI_RESEARCH_MESSAGE } from '@/services/research/protocol'
import type { ResearchedPage } from '@/services/research/protocol'

import { loadInWorkerTab, registerWorkerTabHandlers } from '../discovery/workerTabs'

const MAX_PAGES = 3
const MAX_PAGE_CHARS = 4000
const RESEARCH_TIMEOUT_MS = 20_000

async function readPage(url: string, signal: AbortSignal): Promise<ResearchedPage | null> {
  const snapshot = await loadInWorkerTab(url, new URL(url).origin, signal)
  if (!snapshot) return null
  return { url, title: snapshot.title, text: snapshot.text.slice(0, MAX_PAGE_CHARS) }
}

async function readPages(urls: string[], from?: string): Promise<ResearchedPage[]> {
  const signal = AbortSignal.timeout(RESEARCH_TIMEOUT_MS)
  const safe = urls.filter((url) => isSafeToRead(url, from)).slice(0, MAX_PAGES)
  const pages = await Promise.all(safe.map((url) => readPage(url, signal)))
  return pages.filter((page): page is ResearchedPage => page !== null)
}

export function registerResearchHandlers() {
  registerWorkerTabHandlers()
  listen(BUI_RESEARCH_MESSAGE, (message, sender) =>
    sender.tab?.id === undefined ? undefined : readPages(message.urls, sender.url),
  )
}
