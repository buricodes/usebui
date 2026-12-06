import { describe, expect, it, vi } from 'vitest'

import { PAGE_REQUEST_EVENT } from '@/const/pageRequests'

describe('networkWatch', () => {
  it('reports when the page starts and finishes a fetch, and passes the answer through', async () => {
    const answer = new Response('ok')
    window.fetch = vi.fn(async () => answer)
    const signals: string[] = []
    window.addEventListener(PAGE_REQUEST_EVENT, (event) =>
      signals.push((event as CustomEvent).detail as string),
    )
    vi.resetModules()
    await import('./networkWatch')

    expect(await window.fetch('/api/thing')).toBe(answer)
    await Promise.resolve()
    expect(signals).toEqual(['start:1', 'end:1'])

    await window.fetch('/analytics', { keepalive: true })
    expect(signals).toHaveLength(2)
  })
})
