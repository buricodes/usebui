import { describe, expect, it } from 'vitest'

import { timeAgo } from './timeAgo'

describe('timeAgo', () => {
  const now = new Date('2026-10-09T18:00:00Z').getTime()

  it('reads naturally from seconds to days', () => {
    expect(timeAgo(now - 5_000, now)).toBe('just now')
    expect(timeAgo(now - 12 * 60_000, now)).toBe('12 min ago')
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 h ago')
    expect(timeAgo(now - 30 * 3_600_000, now)).toBe('yesterday')
    expect(timeAgo(now - 5 * 86_400_000, now)).toBe('4 Oct')
  })
})
