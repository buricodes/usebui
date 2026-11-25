import { describe, expect, it } from 'vitest'

import { parseActEvent } from './actEvents'

describe('parseActEvent', () => {
  it('accepts a step with a known kind', () => {
    expect(parseActEvent('act.step', { index: 0, kind: 'say', text: 'Hi' })).toEqual({
      event: 'act.step',
      data: { index: 0, kind: 'say', text: 'Hi' },
    })
  })

  it('accepts audio, errors and the end', () => {
    expect(parseActEvent('act.audio', { index: 2, b64: 'AA' })?.event).toBe('act.audio')
    expect(parseActEvent('act.error', { stage: 'llm', message: 'no' })?.event).toBe('act.error')
    expect(parseActEvent('act.end', { next: true, steps: 3 })?.event).toBe('act.end')
  })

  it('drops unknown kinds, unknown events and malformed payloads', () => {
    expect(parseActEvent('act.step', { index: 0, kind: 'dance' })).toBeNull()
    expect(parseActEvent('act.audio', { index: 1 })).toBeNull()
    expect(parseActEvent('mystery', {})).toBeNull()
    expect(parseActEvent('act.end', 'oops')).toBeNull()
  })
})
