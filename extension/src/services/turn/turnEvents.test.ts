import { describe, expect, it } from 'vitest'

import { parseTurnEvent } from './turnEvents'

describe('parseTurnEvent', () => {
  it('accepts a known server event with an object payload', () => {
    expect(parseTurnEvent('done', { totalSentences: 2 })).toEqual({
      event: 'done',
      data: { totalSentences: 2 },
    })
  })

  it('drops unknown or malformed events', () => {
    expect(parseTurnEvent('__malformed__', 'not json')).toBeNull()
    expect(parseTurnEvent('mystery', {})).toBeNull()
    expect(parseTurnEvent('done', null)).toBeNull()
  })
})
