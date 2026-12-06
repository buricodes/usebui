import { describe, expect, it } from 'vitest'

import { popoverAlign } from './popoverAlign'

const bounds = { left: 0, right: 800 }

describe('popoverAlign', () => {
  it('opens to the right when there is room', () => {
    expect(popoverAlign({ left: 100, right: 180 }, bounds, 300)).toBe('start')
  })

  it('opens to the left near the right edge', () => {
    expect(popoverAlign({ left: 700, right: 780 }, bounds, 300)).toBe('end')
  })

  it('stays on the right when neither side fits', () => {
    expect(popoverAlign({ left: 100, right: 180 }, { left: 0, right: 250 }, 300)).toBe('start')
  })
})
