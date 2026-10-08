import { listenFromTab } from '@/messaging'
import { BUI_RESEARCH_MESSAGE } from '@/services/research/protocol'
import type { ResearchedPage } from '@/services/research/protocol'

import { loadInWorkerTab } from '../discovery/workerTabs'

const MAX_PAGES = 3
const MAX_PAGE_CHARS = 4000
const RESEARCH_TIMEOUT_MS = 20_000

async function readPage(url: string, signal: AbortSignal): Promise<ResearchedPage | null> {
  const snapshot = await loadInWorkerTab(url, new URL(url).origin, signal)
  if (!snapshot) return null
  return { url: snapshot.url, title: snapshot.title, text: snapshot.text.slice(0, MAX_PAGE_CHARS) }
}

export async function readPages(urls: string[]): Promise<ResearchedPage[]> {
  const signal = AbortSignal.timeout(RESEARCH_TIMEOUT_MS)
  const pages = await Promise.all(urls.slice(0, MAX_PAGES).map((url) => readPage(url, signal)))
  return pages.filter((page): page is ResearchedPage => page !== null)
}

export function registerResearchHandlers() {
  listenFromTab(BUI_RESEARCH_MESSAGE, (message) => readPages(message.urls))
}
