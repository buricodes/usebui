import { describe, expect, it } from 'vitest'

import { absoluteImage } from './mainImage'

describe('absoluteImage', () => {
  it('resolves a relative picture against the page and keeps only https', () => {
    expect(absoluteImage('/img/a.jpg', 'https://shop.example/p/1')).toBe(
      'https://shop.example/img/a.jpg',
    )
    expect(absoluteImage('http://shop.example/a.jpg', 'https://shop.example/')).toBeUndefined()
    expect(absoluteImage(undefined, 'https://shop.example/')).toBeUndefined()
  })
})
