import { beforeEach, describe, expect, it, vi } from 'vitest'

import { captureTab, PAGE_CHANGING, runStepInTab } from './tabBridge'

let stepReplies: (() => Promise<unknown>)[]
const steps = vi.fn()

beforeEach(() => {
  steps.mockClear()
  vi.stubGlobal('chrome', {
    tabs: {
      get: async () => ({ status: 'complete' }),
      sendMessage: async (_tabId: number, message: { type: string }) => {
        if (message.type === 'bui/act-ready') return true
        steps()
        return (stepReplies.shift() ?? (async () => 'ok'))()
      },
    },
  })
})

const click = { index: 0, kind: 'click' as const, ref: '#4' }

describe('runStepInTab', () => {
  it('returns the page outcome', async () => {
    stepReplies = [async () => 'ok, dialog opened']
    expect(
      await runStepInTab(1, { step: click, trusted: true }, new AbortController().signal),
    ).toBe('ok, dialog opened')
  })

  it('treats a page that went away mid step as a page change, without clicking twice', async () => {
    stepReplies = [
      async () => {
        throw new Error('The message port closed before a response was received.')
      },
    ]
    expect(
      await runStepInTab(1, { step: click, trusted: true }, new AbortController().signal),
    ).toBe(PAGE_CHANGING)
    expect(steps).toHaveBeenCalledTimes(1)
  })

  it('tries again once when no page was listening yet', async () => {
    stepReplies = [
      async () => {
        throw new Error('Could not establish connection. Receiving end does not exist.')
      },
      async () => 'ok',
    ]
    expect(
      await runStepInTab(1, { step: click, trusted: true }, new AbortController().signal),
    ).toBe('ok')
    expect(steps).toHaveBeenCalledTimes(2)
  })
})

describe('captureTab', () => {
  it('reads a page that keeps loading once it has had a fair while', async () => {
    vi.useFakeTimers()
    const capture = { context: { url: 'https://shop.example/item' } }
    vi.stubGlobal('chrome', {
      tabs: {
        get: async () => ({ status: 'loading' }),
        sendMessage: async (_tabId: number, message: { type: string }) =>
          message.type === 'bui/act-ready' ? true : capture,
      },
    })
    const captured = captureTab(
      1,
      { previousUrl: undefined, awaitChange: false },
      new AbortController().signal,
    )
    await vi.advanceTimersByTimeAsync(5_000)
    let done = false
    void captured.then(() => (done = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1_500)
    expect(await captured).toBe(capture)
    vi.useRealTimers()
  })
})
