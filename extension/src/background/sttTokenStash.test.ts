import { describe, expect, it, vi } from 'vitest'

import { createTokenStash } from './sttTokenStash'

function fetcher() {
  let count = 0
  return vi.fn(async () => ({ ok: true as const, data: { token: `t${++count}` } }))
}

describe('createTokenStash', () => {
  it('fetches on first use and keeps a spare for the next one', async () => {
    const fetchToken = fetcher()
    const take = createTokenStash(fetchToken)
    expect((await take()).ok && (await take()).ok).toBe(true)
    expect(fetchToken).toHaveBeenCalledTimes(3)
  })

  it('hands out the spare it fetched earlier', async () => {
    const fetchToken = fetcher()
    const take = createTokenStash(fetchToken)
    await take()
    const second = await take()
    expect(second.ok && second.data.token).toBe('t1')
  })

  it('throws away a spare that is too old', async () => {
    const fetchToken = fetcher()
    let clock = 0
    const take = createTokenStash(fetchToken, () => clock)
    await take()
    clock = 11 * 60_000
    const fresh = await take()
    expect(fresh.ok && fresh.data.token).toBe('t4')
  })
})
