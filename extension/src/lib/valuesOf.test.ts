import { describe, expect, it } from 'vitest'

import { valuesOf } from './valuesOf'

describe('valuesOf', () => {
  it('lists the members in the order written', () => {
    expect(valuesOf<'a' | 'b' | 'c'>({ b: true, a: true, c: true })).toEqual(['b', 'a', 'c'])
  })
})
