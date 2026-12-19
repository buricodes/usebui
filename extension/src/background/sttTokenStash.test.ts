import { describe, expect, it, vi } from 'vitest'

import { createTokenStash } from './sttTokenStash'

function fetcher() {
  let count = 0
  return vi.fn(async () => ({
    ok: true as const,
    data: { token: `t${++count}`, provider: 'deepgram' as const },
  }))
}

describe('createTokenStash', () => {
  it('fetches on first use and keeps a spare for the next one', async () => {
    const fetchToken = fetcher()
    const take = createTokenStash(fetchToken).take
    expect((await take()).ok && (await take()).ok).toBe(true)
    expect(fetchToken).toHaveBeenCalledTimes(3)
  })

  it('fetches once, not twice, when there is no fresh spare', async () => {
    const fetchToken = fetcher()
    let clock = 0
    const take = createTokenStash(fetchToken, () => clock).take
    await take()
    clock = 11 * 60_000
    const calls = fetchToken.mock.calls.length
    const pending = take()
    expect(fetchToken.mock.calls.length).toBe(calls + 1)
    await pending
  })

  it('hands out the spare it fetched earlier', async () => {
    const fetchToken = fetcher()
    const take = createTokenStash(fetchToken).take
    await take()
    const second = await take()
    expect(second.ok && second.data.token).toBe('t2')
  })

  it('throws away a spare that is too old', async () => {
    const fetchToken = fetcher()
    let clock = 0
    const take = createTokenStash(fetchToken, () => clock).take
    await take()
    clock = 11 * 60_000
    const fresh = await take()
    expect(fresh.ok && fresh.data.token).toBe('t3')
  })

  it('primes a spare only when it has none that is fresh', async () => {
    const fetchToken = fetcher()
    let clock = 0
    const stash = createTokenStash(fetchToken, () => clock)
    await stash.take()
    stash.prime()
    expect(fetchToken).toHaveBeenCalledTimes(2)
    clock = 11 * 60_000
    stash.prime()
    stash.prime()
    expect(fetchToken).toHaveBeenCalledTimes(3)
  })

  it('never primes before the mic has been used', () => {
    const fetchToken = fetcher()
    const stash = createTokenStash(fetchToken)
    stash.prime()
    stash.prime()
    expect(fetchToken).not.toHaveBeenCalled()
  })

  it('stops priming half an hour after the mic was last used', async () => {
    const fetchToken = fetcher()
    let clock = 0
    const stash = createTokenStash(fetchToken, () => clock)
    await stash.take()
    clock = 31 * 60_000
    stash.prime()
    expect(fetchToken).toHaveBeenCalledTimes(2)
  })
})
