import { describe, expect, it } from 'vitest'

import { spokenActivityOf } from './spokenActivity'

describe('spokenActivityOf', () => {
  it('sends nothing when nothing happened while the user spoke', () => {
    expect(spokenActivityOf({ journey: [], pageChanges: [] })).toBeUndefined()
  })

  it('keeps the latest pages and changes within the server limits', () => {
    const journey = Array.from({ length: 15 }, (_, i) => ({
      atMs: i,
      title: `Page ${i}`,
      address: 'a.test',
      changes: [],
    }))
    const pageChanges = Array.from({ length: 70 }, (_, i) => ({ atMs: i, line: `change ${i}` }))
    const activity = spokenActivityOf({ journey, pageChanges })
    expect(activity?.journey).toHaveLength(12)
    expect(activity?.journey?.[0]?.title).toBe('Page 3')
    expect(activity?.pageChanges).toHaveLength(60)
    expect(activity?.pageChanges?.at(-1)?.line).toBe('change 69')
  })

  it('leaves out an empty list', () => {
    const activity = spokenActivityOf({ journey: [], pageChanges: [{ atMs: 5, line: 'opened' }] })
    expect(activity).toEqual({ journey: undefined, pageChanges: [{ atMs: 5, line: 'opened' }] })
  })
})
