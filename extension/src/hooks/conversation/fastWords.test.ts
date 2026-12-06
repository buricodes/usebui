import { describe, expect, it } from 'vitest'

import { fastWordsOf } from './fastWords'

describe('fastWordsOf', () => {
  it('takes typed or transcribed words', () => {
    expect(fastWordsOf({ kind: 'typed', text: '  open billing ' })).toBe('open billing')
    expect(fastWordsOf({ kind: 'voice', recording: { transcript: 'send it' } })).toBe('send it')
    expect(fastWordsOf({ kind: 'voice', recording: {} })).toBeUndefined()
    expect(fastWordsOf({ kind: 'typed', text: '   ' })).toBeUndefined()
  })
})
