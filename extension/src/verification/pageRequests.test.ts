import { describe, expect, it } from 'vitest'

import { PAGE_REQUEST_EVENT } from '@/const/pageRequests'

import { listenForPageRequests, requestsStartedSince } from './pageRequests'

function send(detail: string) {
  window.dispatchEvent(new CustomEvent(PAGE_REQUEST_EVENT, { detail }))
}

describe('requestsStartedSince', () => {
  it('counts the page requests a step started until they finish', () => {
    const stop = listenForPageRequests()
    const before = performance.now()
    send('start:1')
    send('start:2')
    expect(requestsStartedSince(before)).toBe(2)
    send('end:1')
    send('end:2')
    expect(requestsStartedSince(before)).toBe(0)
    stop()
  })

  it('ignores requests from before the step and ones that run for ages', () => {
    const stop = listenForPageRequests()
    send('start:3')
    const after = performance.now() + 1
    expect(requestsStartedSince(after)).toBe(0)
    expect(requestsStartedSince(0, performance.now() + 6000)).toBe(0)
    send('end:3')
    stop()
  })

  it('ignores anything that is not a request signal', () => {
    const stop = listenForPageRequests()
    const before = performance.now()
    send('hello')
    send('start:')
    expect(requestsStartedSince(before)).toBe(0)
    stop()
  })
})
