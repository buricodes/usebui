import { describe, expect, it } from 'vitest'

import type { Gesture } from '@/types/api/models.generated'

import { keepGesture } from './keepGesture'

function gesture(circledText: string): Gesture {
  return { kind: 'region', surface: 'dom', circledText, candidates: [] }
}

describe('keepGesture', () => {
  it('keeps the last three in the order they were made', () => {
    const kept = ['a', 'b', 'c', 'd'].reduce<Gesture[]>(
      (all, text) => keepGesture(all, gesture(text)),
      [],
    )
    expect(kept.map((g) => g.circledText)).toEqual(['b', 'c', 'd'])
  })
})
