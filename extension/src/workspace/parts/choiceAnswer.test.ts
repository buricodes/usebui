import { describe, expect, it } from 'vitest'

import { choiceAnswer, togglePick } from './choiceAnswer'

describe('togglePick', () => {
  it('replaces the pick when only one is allowed', () => {
    expect(togglePick(['A'], 'B', false)).toEqual(['B'])
  })

  it('adds and removes picks when several are allowed', () => {
    expect(togglePick(['A'], 'B', true)).toEqual(['A', 'B'])
    expect(togglePick(['A', 'B'], 'A', true)).toEqual(['B'])
  })
})

describe('choiceAnswer', () => {
  it('puts the question and the picks in one line', () => {
    expect(choiceAnswer('Which matters most?', ['Price', 'Weight'])).toBe(
      'Which matters most? Price, Weight',
    )
  })
})
