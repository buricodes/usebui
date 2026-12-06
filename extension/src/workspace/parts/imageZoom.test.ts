import { describe, expect, it } from 'vitest'

import { NO_ZOOM, panBy, stepIndex, toggleZoom, zoomBy } from './imageZoom'

describe('image zoom', () => {
  it('zooms between one and four times and back to rest', () => {
    expect(zoomBy(NO_ZOOM, 10, 400, 300).scale).toBe(4)
    expect(zoomBy({ scale: 2, x: 50, y: 0 }, 0.1, 400, 300)).toEqual(NO_ZOOM)
    expect(toggleZoom(NO_ZOOM).scale).toBe(2.5)
    expect(toggleZoom({ scale: 2.5, x: 10, y: 10 })).toEqual(NO_ZOOM)
  })

  it('keeps a zoomed picture inside its frame when dragged', () => {
    const zoomed = { scale: 2, x: 0, y: 0 }
    expect(panBy(zoomed, 1000, -1000, 400, 300)).toEqual({ scale: 2, x: 200, y: -150 })
    expect(panBy(NO_ZOOM, 50, 50, 400, 300)).toEqual(NO_ZOOM)
  })

  it('steps through pictures and wraps around', () => {
    expect(stepIndex(0, -1, 3)).toBe(2)
    expect(stepIndex(2, 1, 3)).toBe(0)
  })
})
