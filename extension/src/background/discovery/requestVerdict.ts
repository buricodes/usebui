import type { BackendResult } from '@/lib/backendError'
import type { DiscoveryVerdict, PageSnapshot } from '@/types/discovery'

import { backendJson } from '../backendFetch'

export function requestVerdict(
  goal: string,
  synonyms: string[],
  page: PageSnapshot,
  signal: AbortSignal,
): Promise<BackendResult<DiscoveryVerdict>> {
  return backendJson<DiscoveryVerdict>('discovery', '/api/v1/discover/step', {
    json: { goal, synonyms, page },
    signal,
  })
}
