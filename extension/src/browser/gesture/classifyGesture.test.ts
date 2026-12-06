import { describe, expect, it } from 'vitest'

import { classifyGesture } from './classifyGesture'
import type { GesturePoint } from './classifyGesture'

function at(points: Array<[number, number]>): GesturePoint[] {
  return points.map(([x, y], t) => ({ x, y, t }))
}

describe('classifyGesture', () => {
  it('reads a tap as a point', () => {
    expect(classifyGesture(at([[10, 10]]))).toEqual({ kind: 'point', x: 10, y: 10 })
  })

  it('reads a closed loop as a region', () => {
    const loop = at([
      [0, 0],
      [100, 0],
      [100, 60],
      [0, 60],
      [0, 0],
    ])
    expect(classifyGesture(loop).kind).toBe('region')
  })

  it('reads an open stroke as a line instead of a point', () => {
    const underline = at([
      [0, 50],
      [60, 52],
      [140, 51],
    ])
    expect(classifyGesture(underline)).toMatchObject({ kind: 'line', path: underline })
  })
})
