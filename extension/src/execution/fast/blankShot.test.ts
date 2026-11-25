import { describe, expect, it } from 'vitest'

import { isBlankShot } from './blankShot'

function pixels(...colours: [number, number, number][]): Uint8ClampedArray {
  return new Uint8ClampedArray(colours.flatMap(([r, g, b]) => [r, g, b, 255]))
}

describe('isBlankShot', () => {
  it('sees a picture of one flat colour as blank', () => {
    expect(isBlankShot(pixels([255, 255, 255], [253, 255, 254], [255, 252, 255]))).toBe(true)
  })

  it('sees anything drawn on it as a real picture', () => {
    expect(isBlankShot(pixels([255, 255, 255], [255, 255, 255], [40, 40, 40]))).toBe(false)
  })
})
