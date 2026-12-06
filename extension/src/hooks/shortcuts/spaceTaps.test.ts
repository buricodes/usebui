import { describe, expect, it } from 'vitest'

import { DOUBLE_TAP_MS, HOLD_MS, spaceTaps } from './spaceTaps'

describe('spaceTaps', () => {
  it('reads two quick taps as a double tap and remembers where the page was', () => {
    const taps = spaceTaps()
    expect(taps.down(0, 120)).toEqual({ kind: 'press' })
    expect(taps.up(80)).toBe('tap')
    expect(taps.down(80 + DOUBLE_TAP_MS - 10, 900)).toEqual({ kind: 'double', scrollBack: 120 })
    expect(taps.up(500)).toBe('none')
  })

  it('treats taps too far apart as two single taps', () => {
    const taps = spaceTaps()
    taps.down(0, 0)
    taps.up(60)
    expect(taps.down(60 + DOUBLE_TAP_MS + 1, 0)).toEqual({ kind: 'press' })
  })

  it('does not count a hold as the first tap', () => {
    const taps = spaceTaps()
    taps.down(0, 0)
    expect(taps.up(HOLD_MS + 5)).toBe('hold')
    expect(taps.down(HOLD_MS + 50, 0)).toEqual({ kind: 'press' })
  })

  it('ignores key repeat and forgets everything on reset', () => {
    const taps = spaceTaps()
    taps.down(0, 0)
    expect(taps.down(30, 0)).toEqual({ kind: 'repeat' })
    taps.up(60)
    taps.reset()
    expect(taps.down(100, 0)).toEqual({ kind: 'press' })
  })
})
