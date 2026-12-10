import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ActStep } from '@/types/api/models.generated'

import { clearDrawnMarks, drawMark, fadeLooseMarks, hasDrawnMarks } from './drawMarks'

vi.mock('@/annotation/handFont', () => ({ loadHandFont: async () => undefined }))
vi.mock('@/annotation/ink', () => ({ inkFor: () => ({ colour: '#f00', busy: false, halo: '' }) }))
vi.mock('./stepTarget', () => ({ targetOf: () => ({ element: null, point: { x: 200, y: 200 } }) }))

const SHOT = { width: window.innerWidth, height: window.innerHeight }

const draw = (fields: Partial<ActStep>): ActStep => ({ index: 0, kind: 'draw', ...fields })

afterEach(() => {
  clearDrawnMarks()
  vi.useRealTimers()
})

describe('marks on a canvas', () => {
  it('boxes a whole area from the screenshot, not a small square', async () => {
    const step = draw({ text: 'box', x: 100, y: 120, toX: 400, toY: 300 })
    expect(await drawMark(step, SHOT)).toBe('ok, drew a box')
    expect(hasDrawnMarks()).toBe(true)
  })

  it('lets marks placed by position go when the board moves', async () => {
    await drawMark(draw({ text: 'arrow', x: 200, y: 200 }), SHOT)
    fadeLooseMarks()
    expect(hasDrawnMarks()).toBe(false)
  })

  it('fades every mark after a quiet spell', async () => {
    vi.useFakeTimers()
    await drawMark(draw({ text: 'box', x: 10, y: 10, toX: 90, toY: 90 }), SHOT)
    vi.advanceTimersByTime(30_000)
    expect(hasDrawnMarks()).toBe(false)
  })
})
