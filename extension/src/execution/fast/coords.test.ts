import { describe, expect, it } from 'vitest'

import { dragPath, hasPoint, scrolledPoint, shotToViewport } from './coords'

describe('shotToViewport', () => {
  it('scales screenshot pixels to page pixels on each axis', () => {
    const shot = { width: 1280, height: 800 }
    expect(shotToViewport({ x: 640, y: 400 }, shot, { width: 1440, height: 900 })).toEqual({
      x: 720,
      y: 450,
    })
    expect(shotToViewport({ x: 100, y: 50 }, shot, { width: 1280, height: 800 })).toEqual({
      x: 100,
      y: 50,
    })
  })
})

describe('dragPath', () => {
  it('walks evenly to the end point', () => {
    const path = dragPath({ x: 0, y: 0 }, { x: 100, y: 50 }, 4)
    expect(path).toHaveLength(4)
    expect(path[0]).toEqual({ x: 25, y: 12.5 })
    expect(path.at(-1)).toEqual({ x: 100, y: 50 })
  })
})

describe('hasPoint', () => {
  it('needs both numbers', () => {
    expect(hasPoint(1, 2)).toBe(true)
    expect(hasPoint(1, undefined)).toBe(false)
  })
})

describe('scrolledPoint', () => {
  it('keeps a page point under the same spot as the page scrolls', () => {
    expect(scrolledPoint({ x: 100, y: 300 }, { x: 0, y: 0 }, { x: 0, y: 200 })).toEqual({
      x: 100,
      y: 100,
    })
  })
})
