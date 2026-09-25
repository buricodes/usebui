import { getAuthHeaders } from '@/background/clerkAuth'
import { BUI_BACKEND_URL } from '@/lib/env'
import { pushDebugLogs } from '@/lib/debugLog'
import type { DiscoveryVerdict, PageSnapshot } from '@/types/discovery'

export async function requestVerdict(
  goal: string,
  synonyms: string[],
  page: PageSnapshot,
  signal: AbortSignal,
): Promise<DiscoveryVerdict | null> {
  try {
    const response = await fetch(`${BUI_BACKEND_URL}/api/v1/discover/step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
      body: JSON.stringify({ goal, synonyms, page }),
      signal,
    })
    if (!response.ok) {
      pushDebugLogs([`[discovery] verdict failed: HTTP ${response.status}`])
      return null
    }
    const envelope = await response.json()
    return (envelope?.data as DiscoveryVerdict | undefined) ?? null
  } catch (error) {
    if (!signal.aborted) {
      pushDebugLogs([
        `[discovery] verdict failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
    }
    return null
  }
}
