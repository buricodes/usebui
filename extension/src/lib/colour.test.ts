import { describe, expect, it } from 'vitest'

import { mixHex, parseRgba, relativeLuminance } from './colour'

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance(0, 0, 0)).toBe(0)
    expect(relativeLuminance(255, 255, 255)).toBeCloseTo(1)
  })
})

describe('parseRgba', () => {
  it('reads rgb, rgba and the space separated form', () => {
    expect(parseRgba('rgb(10, 20, 30)')).toEqual([10, 20, 30, 1])
    expect(parseRgba('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30, 0.5])
    expect(parseRgba('rgb(10 20 30 / 0.25)')).toEqual([10, 20, 30, 0.25])
  })

  it('returns null for anything else', () => {
    expect(parseRgba('transparent')).toBeNull()
    expect(parseRgba('rgb(a, b, c)')).toBeNull()
  })
})

describe('mixHex', () => {
  it('blends two hex colours by the amount given', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('rgb(0,0,0)')
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('rgb(128,128,128)')
    expect(mixHex('#ff9061', '#000000', 1)).toBe('rgb(0,0,0)')
  })

  it('keeps the amount between the two colours', () => {
    expect(mixHex('#000000', '#ffffff', 2)).toBe('rgb(255,255,255)')
    expect(mixHex('#000000', '#ffffff', -1)).toBe('rgb(0,0,0)')
  })
})
