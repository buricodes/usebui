import { describe, expect, it } from 'vitest'

import { cursorModeFor } from './cursorMode'

const idle = {
  listening: false,
  drawing: false,
  speaking: false,
  waiting: false,
  thinking: false,
  signedOut: false,
}

describe('cursorModeFor', () => {
  it('shows thinking while Bui works something out quietly', () => {
    expect(cursorModeFor({ ...idle, thinking: true })).toBe('thinking')
  })

  it('lets listening, speaking and waiting win over thinking', () => {
    expect(cursorModeFor({ ...idle, thinking: true, speaking: true })).toBe('speaking')
    expect(cursorModeFor({ ...idle, thinking: true, waiting: true })).toBe('processing')
    expect(cursorModeFor({ ...idle, thinking: true, listening: true })).toBe('listening')
  })

  it('falls back to the plain pointer', () => {
    expect(cursorModeFor(idle)).toBe('pointer')
  })
})
