import { describe, expect, it } from 'vitest'

import {
  barRects,
  endLabelY,
  labelStride,
  nearestIndex,
  plotFor,
  shortLabel,
} from './chartGeometry'

const series = [{ name: 'Sales', values: [10, 40, 20] }]

describe('plotFor', () => {
  it('splits the plot width into one band per label', () => {
    const plot = plotFor({ width: 364, height: 240, fromZero: true }, ['A', 'B', 'C'], series)
    expect(plot.width).toBe(300)
    expect(plot.band).toBe(100)
    expect(plot.scale.max).toBe(40)
  })
})

describe('barRects', () => {
  it('caps bar width and grows bars from the baseline', () => {
    const plot = plotFor({ width: 364, height: 240, fromZero: true }, ['A', 'B', 'C'], series)
    const rects = barRects(plot, series, 3)
    expect(rects).toHaveLength(3)
    expect(rects.every((rect) => rect.width <= 44)).toBe(true)
    expect(rects[1]!.y + rects[1]!.height).toBeCloseTo(plot.height)
    expect(rects[1]!.height).toBeGreaterThan(rects[0]!.height)
  })
})

describe('labelStride and nearestIndex', () => {
  it('skips labels when they would not fit their band', () => {
    const labels = Array.from({ length: 20 }, () => 'A rather long label')
    const plot = plotFor({ width: 664, height: 240, fromZero: true }, labels, series)
    expect(labelStride(plot, labels)).toBeGreaterThan(1)
    expect(labelStride(plot, ['A', 'B'])).toBe(1)
  })

  it('shortens long labels', () => {
    expect(shortLabel('The Coming Woman: A Novel')).toBe('The Coming Woma…')
  })

  it('finds the band under the pointer', () => {
    const plot = plotFor({ width: 364, height: 240, fromZero: true }, ['A', 'B', 'C'], series)
    expect(nearestIndex(150, plot, 3)).toBe(1)
    expect(nearestIndex(999, plot, 3)).toBe(2)
  })
})

describe('endLabelY', () => {
  it('puts the label below a falling line and above a rising one', () => {
    expect(
      endLabelY(
        [
          { x: 0, y: 10 },
          { x: 10, y: 50 },
        ],
        200,
      ),
    ).toBe(68)
    expect(
      endLabelY(
        [
          { x: 0, y: 50 },
          { x: 10, y: 10 },
        ],
        200,
      ),
    ).toBe(0)
  })
})
