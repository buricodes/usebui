import { describe, expect, it } from 'vitest'

import { cursorModeFor, cursorModeWith } from './cursorMode'

const idle = {
  listening: false,
  drawing: false,
  speaking: false,
  waiting: false,
  signedOut: false,
}

describe('cursorModeFor', () => {
  it('lets listening win over speaking and speaking over waiting', () => {
    expect(cursorModeFor({ ...idle, speaking: true, waiting: true })).toBe('speaking')
    expect(cursorModeFor({ ...idle, waiting: true })).toBe('processing')
    expect(cursorModeFor({ ...idle, speaking: true, listening: true })).toBe('listening')
  })

  it('falls back to the plain pointer', () => {
    expect(cursorModeFor(idle)).toBe('pointer')
  })

  it('lets a live fast task decide the look, and the flags otherwise', () => {
    const speakingFlag = {
      listening: false,
      drawing: false,
      speaking: true,
      waiting: false,
      signedOut: false,
    }
    expect(cursorModeWith('pointer', speakingFlag)).toBe('pointer')
    expect(cursorModeWith(null, speakingFlag)).toBe('speaking')
  })
})
