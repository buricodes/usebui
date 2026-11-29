import { describe, expect, it } from 'vitest'

import { boxRect, startPoint } from './boxLava'
import { funnelShape } from './lavaDrain'

const box = { left: 524, top: 204, width: 900, height: 680 }

describe('boxRect', () => {
  it('sits in the bottom right corner at full size on a large screen', () => {
    expect(boxRect({ width: 1440, height: 900 })).toEqual(box)
  })

  it('shrinks to the screen with a gap on a small one', () => {
    expect(boxRect({ width: 600, height: 500 })).toEqual({
      left: 16,
      top: 16,
      width: 568,
      height: 468,
    })
  })
})

describe('startPoint', () => {
  it('starts at the cursor', () => {
    expect(startPoint({ x: 300, y: 120 }, box)).toEqual({ x: 300, y: 120 })
  })

  it('starts at the box corner when the cursor was never seen', () => {
    expect(startPoint({ x: 0, y: 0 }, box)).toEqual({ x: 1424, y: 884 })
  })
})

describe('funnelShape', () => {
  const cursor = { x: 300, y: 120 }

  it('covers the whole box at the start of the drain', () => {
    const xs = funnelShape(cursor, box, 1).map((point) => point.x)
    expect(Math.min(...xs)).toBeCloseTo(box.left)
    expect(Math.max(...xs)).toBeCloseTo(box.left + box.width)
  })

  it('narrows to the cursor at the end of the drain', () => {
    for (const point of funnelShape(cursor, box, 0)) expect(point).toEqual(cursor)
  })
})
