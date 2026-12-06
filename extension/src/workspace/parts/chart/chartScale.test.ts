import { describe, expect, it } from 'vitest'

import {
  changeSinceFirst,
  formatTick,
  formatValue,
  niceScale,
  project,
  singleBarColour,
} from './chartScale'

describe('niceScale', () => {
  it('rounds the top up to a clean tick from zero', () => {
    expect(niceScale([12, 87, 54])).toEqual({ min: 0, max: 100, ticks: [0, 25, 50, 75, 100] })
  })

  it('reaches below zero when values do', () => {
    const scale = niceScale([-30, 40])
    expect(scale.min).toBeLessThanOrEqual(-30)
    expect(scale.max).toBeGreaterThanOrEqual(40)
    expect(scale.ticks).toContain(0)
  })

  it('can leave zero out for lines', () => {
    expect(niceScale([900, 1500], false).min).toBeGreaterThan(0)
  })

  it('handles all zero values', () => {
    expect(niceScale([0, 0])).toEqual({ min: 0, max: 1, ticks: [0, 1] })
  })
})

describe('project', () => {
  it('maps a value onto a length', () => {
    expect(project(50, { min: 0, max: 100, ticks: [] }, 200)).toBe(100)
  })
})

describe('formatValue', () => {
  it('compacts large numbers and adds the unit', () => {
    expect(formatValue(1284000, 'users')).toBe('1.3M users')
    expect(formatValue(1284)).toBe('1,284')
    expect(formatValue(43, '%')).toBe('43%')
    expect(formatValue(1499, '£')).toBe('£1,499')
    expect(formatValue(-20, '£')).toBe('-£20')
  })
})

describe('changeSinceFirst', () => {
  it('describes the change from the first to the last value', () => {
    expect(changeSinceFirst({ labels: ['May', 'Oct'], series: [{ values: [200, 150] }] })).toBe(
      '-25% since May',
    )
  })

  it('stays quiet for several series', () => {
    expect(
      changeSinceFirst({ labels: ['a', 'b'], series: [{ values: [1, 2] }, { values: [1, 2] }] }),
    ).toBeUndefined()
  })
})

describe('singleBarColour', () => {
  it('lights up bars above two fifths of the peak', () => {
    expect(singleBarColour(50, 100)).toBe('#FF9061')
    expect(singleBarColour(30, 100)).toBe('rgba(255,255,255,.22)')
  })
})

describe('formatTick', () => {
  it('compacts every tick when the scale reaches ten thousand', () => {
    const scale = niceScale([7500, 17500], false)
    expect(scale.ticks.map((tick) => formatTick(tick, scale))).not.toContain('7,500')
    expect(formatTick(2000, niceScale([0, 2000]))).toBe('2,000')
  })
})
