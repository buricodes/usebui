import { describe, expect, it } from 'vitest'

import { outcomeLine } from './doneLog'
import {
  TARGET_CLICKED,
  asksUser,
  joinSteers,
  openMove,
  routeStart,
  waitsForUser,
} from './steering'

describe('steering', () => {
  it('steers a live task with the new words, and starts fresh otherwise', () => {
    expect(routeStart(true, 'no, the other one')).toBe('steer')
    expect(routeStart(false, 'send it')).toBe('new')
    expect(routeStart(true, '  ')).toBe('new')
  })

  it('keeps every request said before the next round, in order', () => {
    const first = joinSteers(undefined, 'find headphones in the background')
    expect(joinSteers(first, 'find a walk in the background')).toBe(
      'find headphones in the background\nfind a walk in the background',
    )
  })

  it('keeps a task open when its last line asked the user something', () => {
    expect(asksUser(['said "Which account?"', 'click #3: ok'])).toBe(true)
    expect(asksUser(['said "Which account?"', 'said "Done, it is sent."'])).toBe(false)
    expect(asksUser([])).toBe(false)
    const long =
      'I found three accounts called Smith: personal, work and shared. Which one should I use?'
    expect(asksUser([outcomeLine({ index: 0, kind: 'say', text: long }, '')])).toBe(true)
    expect(waitsForUser(true, [])).toBe(true)
  })

  it('turns what woke the task into the next steer, or the end', () => {
    expect(openMove({ kind: 'steer', words: 'carry on' })).toEqual({ steer: 'carry on' })
    expect(openMove({ kind: 'hit' })).toEqual({ steer: TARGET_CLICKED })
    expect(openMove({ kind: 'miss' })).toBe('end')
    expect(openMove(null)).toBe('end')
  })
})
