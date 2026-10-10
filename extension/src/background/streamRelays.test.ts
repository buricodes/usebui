import { describe, expect, it } from 'vitest'

import { streamRelays } from './streamRelays'

function held() {
  let finish: () => void = () => undefined
  let signal: AbortSignal | undefined
  const stream = (given: AbortSignal) => {
    signal = given
    return new Promise<void>((resolve) => (finish = resolve))
  }
  return { stream, finish: () => finish(), signal: () => signal }
}

describe('streamRelays', () => {
  it('stops every stream of a closed tab and leaves other tabs alone', () => {
    const relays = streamRelays()
    const mine = held()
    const other = held()
    relays.run('a', 1, mine.stream, () => undefined)
    relays.run('b', 2, other.stream, () => undefined)
    relays.abortTab(1)
    expect(mine.signal()?.aborted).toBe(true)
    expect(other.signal()?.aborted).toBe(false)
  })

  it('keeps a newer stream stoppable when an older one with the same id ends', async () => {
    const relays = streamRelays()
    const first = held()
    const second = held()
    relays.run('p', 1, first.stream, () => undefined)
    relays.run('p', 1, second.stream, () => undefined)
    first.finish()
    await new Promise((resolve) => setTimeout(resolve, 0))
    relays.abort('p')
    expect(second.signal()?.aborted).toBe(true)
  })

  it('reports a failure only when nobody stopped the stream', async () => {
    const relays = streamRelays()
    const errors: string[] = []
    relays.run(
      'x',
      1,
      async () => Promise.reject(new Error('boom')),
      (e) => errors.push(e.reason),
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(errors).toEqual(['internal'])
  })
})
