import { describe, expect, it } from 'vitest'

import { figuresOf, snippetOf } from './homeData'

describe('snippetOf', () => {
  it('takes the first paragraph without sources or bold marks', () => {
    const parts = [
      { kind: 'heading' as const, text: 'Desks' },
      { kind: 'paragraph' as const, text: 'Go for the **Flexispot E7** [s1].' },
    ]
    expect(snippetOf(parts)).toBe('Go for the Flexispot E7.')
    expect(snippetOf([{ kind: 'heading', text: 'x' }])).toBeUndefined()
  })
})

describe('figuresOf', () => {
  it('lists today in three numbers', () => {
    expect(figuresOf({ made: 2, errands: 1, said: 9 }).map((figure) => figure.value)).toEqual([
      '2',
      '1',
      '9',
    ])
  })
})
