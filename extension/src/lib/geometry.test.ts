import { describe, expect, it } from 'vitest'

import {
  boxArea,
  centreOf,
  clamp,
  distance,
  overlapArea,
  pathLength,
  scaledToWidth,
} from './geometry'

describe('geometry', () => {
  it('clamps to the range', () => {
    expect(clamp(-1, 0, 1)).toBe(0)
    expect(clamp(0.4, 0, 1)).toBe(0.4)
    expect(clamp(9, 0, 1)).toBe(1)
  })

  it('measures distance and path length', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
    expect(
      pathLength([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
        { x: 3, y: 10 },
      ]),
    ).toBe(11)
    expect(pathLength([{ x: 1, y: 1 }])).toBe(0)
  })

  it('gives zero area for inverted boxes and no overlap', () => {
    expect(boxArea({ left: 10, top: 0, right: 0, bottom: 10 })).toBe(0)
    const a = { left: 0, top: 0, right: 10, bottom: 10 }
    expect(overlapArea(a, { left: 5, top: 5, right: 20, bottom: 20 })).toBe(25)
    expect(overlapArea(a, { left: 10, top: 0, right: 20, bottom: 10 })).toBe(0)
  })

  it('finds the centre', () => {
    expect(centreOf({ left: 10, top: 20, width: 100, height: 40 })).toEqual({ x: 60, y: 40 })
  })

  it('scales down to a maximum width, keeping the shape', () => {
    expect(scaledToWidth(2560, 1600, 1280)).toEqual({ width: 1280, height: 800 })
    expect(scaledToWidth(1000, 700, 1280)).toEqual({ width: 1000, height: 700 })
  })
})
