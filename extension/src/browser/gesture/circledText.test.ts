import { describe, expect, it } from 'vitest'

import { alongLine, insidePolygon, underPoint } from './circledText'

function word(left: number, top: number, width = 40, height = 20): DOMRect {
  return new DOMRect(left, top, width, height)
}

describe('word tests', () => {
  it('keeps words whose centre is inside the circle', () => {
    const inside = insidePolygon([
      { x: 0, y: 0, t: 0 },
      { x: 100, y: 0, t: 1 },
      { x: 100, y: 100, t: 2 },
      { x: 0, y: 100, t: 3 },
    ])
    expect(inside(word(10, 10))).toBe(true)
    expect(inside(word(90, 10))).toBe(false)
  })

  it('keeps the word under a pointed spot', () => {
    const under = underPoint({ x: 20, y: 15 })
    expect(under(word(10, 10))).toBe(true)
    expect(under(word(80, 10))).toBe(false)
  })

  it('keeps words just above an underline', () => {
    const path = [
      { x: 0, y: 34, t: 0 },
      { x: 120, y: 34, t: 1 },
    ]
    const along = alongLine(path, { left: 0, top: 34, width: 120, height: 0 })
    expect(along(word(10, 10))).toBe(true)
    expect(along(word(10, 60))).toBe(false)
    expect(along(word(200, 10))).toBe(false)
  })
})
