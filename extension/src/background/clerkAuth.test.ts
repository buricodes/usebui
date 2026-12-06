import { beforeEach, describe, expect, it, vi } from 'vitest'

const getToken = vi.fn()

vi.mock('@/lib/env', () => ({ CLERK_PUBLISHABLE_KEY: 'pk_test', CLERK_SYNC_HOST: '' }))
vi.mock('@clerk/chrome-extension/client', () => ({
  createClerkClient: async () => ({ session: { getToken } }),
}))

const { tokenExpiry } = await import('./clerkAuth')

async function freshAuth() {
  vi.resetModules()
  return import('./clerkAuth')
}

function tokenExpiringIn(seconds: number): string {
  const claims = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds }))
  return `header.${claims.replace(/=+$/, '')}.signature`
}

beforeEach(() => getToken.mockReset())

describe('tokenExpiry', () => {
  it('reads when a session token runs out', () => {
    const token = tokenExpiringIn(60)
    expect(tokenExpiry(token)).toBeGreaterThan(Date.now() + 55_000)
  })

  it('treats an unreadable token as already expired', () => {
    expect(tokenExpiry('not-a-token')).toBe(0)
  })
})

describe('getAuthHeaders', () => {
  it('reuses a token that still has time left', async () => {
    getToken.mockResolvedValue(tokenExpiringIn(60))
    const { getAuthHeaders } = await freshAuth()
    await getAuthHeaders()
    const second = await getAuthHeaders()
    expect(getToken).toHaveBeenCalledOnce()
    expect(second.Authorization).toMatch(/^Bearer /)
  })

  it('asks for a new token when the held one is about to run out', async () => {
    getToken.mockResolvedValue(tokenExpiringIn(5))
    const { getAuthHeaders } = await freshAuth()
    await getAuthHeaders()
    await getAuthHeaders()
    expect(getToken).toHaveBeenCalledTimes(2)
  })
})
