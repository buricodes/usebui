import { describe, expect, it } from 'vitest'

import { readSlider, sliderReads } from './slider'

function element(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLElement
}

describe('sliders', () => {
  it('reads a native range input', () => {
    expect(readSlider(element('<input type="range" min="0" max="10" value="4">'))).toEqual({
      min: 0,
      max: 10,
      now: 4,
    })
  })

  it('reads an ARIA slider, with defaults for missing ends', () => {
    expect(
      readSlider(
        element(
          '<div role="slider" aria-valuemax="600" aria-valuenow="12" aria-valuetext="0:12"></div>',
        ),
      ),
    ).toEqual({ min: 0, max: 600, now: 12, text: '0:12' })
    expect(readSlider(element('<button>Play</button>'))).toBeNull()
  })

  it('accepts a value within the tolerance of the range', () => {
    const slider = element('<div role="slider" aria-valuemax="600" aria-valuenow="305"></div>')
    expect(sliderReads(slider, 300, 0.02)).toBe(true)
    expect(sliderReads(slider, 200, 0.02)).toBe(false)
  })
})
