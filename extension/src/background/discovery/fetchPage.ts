import { pushDebugLogs } from '@/lib/debugLog'
import type { PageSnapshot } from '@/types/discovery'

const FETCH_TIMEOUT_MS = 8_000

export type ParseHtml = (html: string, url: string) => Promise<PageSnapshot | null>

export async function fetchPage(
  url: string,
  origin: string,
  parse: ParseHtml,
  signal: AbortSignal,
): Promise<PageSnapshot | null> {
  try {
    const response = await fetch(url, {
      credentials: 'include',
      redirect: 'follow',
      signal: AbortSignal.any([signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
    })
    if (!response.ok) return null
    if (!response.headers.get('content-type')?.includes('text/html')) return null
    if (new URL(response.url).origin !== origin) return null
    const html = await response.text()
    if (signal.aborted) return null
    return await parse(html, response.url)
  } catch (error) {
    if (!signal.aborted) {
      pushDebugLogs([
        `[discovery] could not load ${url}: ${error instanceof Error ? error.message : String(error)}`,
      ])
    }
    return null
  }
}
