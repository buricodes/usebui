import { describe, expect, it } from 'vitest'

import { closeUpCrop } from './gesturePicture'

const viewport = { width: 1000, height: 800 }

describe('closeUpCrop', () => {
  it('gives a pointed spot a readable box around it', () => {
    expect(closeUpCrop({ left: 500, top: 400, width: 0, height: 0 }, viewport)).toEqual({
      x: 380,
      y: 280,
      width: 240,
      height: 240,
    })
  })

  it('adds a margin around a circle and stays on screen', () => {
    const crop = closeUpCrop({ left: 900, top: 10, width: 200, height: 100 }, viewport)
    expect(crop.x).toBeGreaterThanOrEqual(0)
    expect(crop.y).toBe(0)
    expect(crop.x + crop.width).toBe(1000)
    expect(crop.width).toBeGreaterThan(0)
  })
})
