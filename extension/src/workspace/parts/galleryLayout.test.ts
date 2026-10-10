import { describe, expect, it } from 'vitest'

import { hiddenCount, mosaicFor } from './galleryLayout'

describe('mosaicFor', () => {
  it('has no mosaic for a single image', () => {
    expect(mosaicFor(1)).toBeNull()
  })

  it('gives one tile per shown image, up to five', () => {
    expect([2, 3, 4, 5, 12].map((count) => mosaicFor(count)?.tiles.length)).toEqual([2, 3, 4, 5, 5])
  })

  it('makes the first tile large once there are three or more', () => {
    expect(mosaicFor(4)?.tiles[0]).toBe('row-span-2')
  })
})

describe('hiddenCount', () => {
  it('counts the images the mosaic leaves out', () => {
    expect([hiddenCount(3), hiddenCount(5), hiddenCount(10)]).toEqual([0, 0, 5])
  })
})
