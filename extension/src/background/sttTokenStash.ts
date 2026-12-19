import type { BackendResult } from '@/lib/backendError'
import type { RealtimeTokenResponse } from '@/types/api/models.generated'

type TokenResult = BackendResult<Partial<RealtimeTokenResponse>>
type Spare = { result: Promise<TokenResult>; fetchedAt: number }

const SPARE_MAX_AGE_MS = 10 * 60_000
const PRIME_AFTER_USE_MS = 30 * 60_000

function usable(result: TokenResult): boolean {
  return result.ok && !!result.data.token && !!result.data.provider
}

export function createTokenStash(fetchToken: () => Promise<TokenResult>, now = Date.now) {
  let spare: Spare | null = null
  let lastTakeAt: number | null = null

  function refill() {
    spare = { result: fetchToken(), fetchedAt: now() }
  }

  function fresh(): Promise<TokenResult> | null {
    return spare && now() - spare.fetchedAt < SPARE_MAX_AGE_MS ? spare.result : null
  }

  return {
    async take(): Promise<TokenResult> {
      lastTakeAt = now()
      const ready = fresh()
      spare = null
      const stocked = ready ? await ready : null
      const result = stocked && usable(stocked) ? stocked : await fetchToken()
      refill()
      return result
    },
    prime() {
      const recentlyUsed = lastTakeAt !== null && now() - lastTakeAt < PRIME_AFTER_USE_MS
      if (recentlyUsed && !fresh()) refill()
    },
  }
}
