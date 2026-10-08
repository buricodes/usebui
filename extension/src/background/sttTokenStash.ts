import type { BackendResult } from '@/lib/backendError'

type TokenResult = BackendResult<{ token?: string }>
type Spare = { result: Promise<TokenResult>; fetchedAt: number }

const SPARE_MAX_AGE_MS = 10 * 60_000

function usable(result: TokenResult): boolean {
  return result.ok && !!result.data.token
}

export function createTokenStash(fetchToken: () => Promise<TokenResult>, now = Date.now) {
  let spare: Spare | null = null

  function refill() {
    spare = { result: fetchToken(), fetchedAt: now() }
  }

  return async function takeToken(): Promise<TokenResult> {
    const ready = spare && now() - spare.fetchedAt < SPARE_MAX_AGE_MS ? spare.result : null
    refill()
    const result = ready ? await ready : null
    return result && usable(result) ? result : fetchToken()
  }
}
