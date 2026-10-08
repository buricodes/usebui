import { describe, expect, it } from 'vitest'

import { revealOnHover, visibleStandIn } from './reveal'

function sized(element: Element, size: number) {
  element.getBoundingClientRect = () => ({ width: size, height: size }) as DOMRect
}

function mount(html: string): HTMLElement {
  document.body.innerHTML = html
  document.querySelectorAll('label, button').forEach((element) => sized(element, 20))
  document.querySelectorAll('input').forEach((element) => sized(element, 0))
  return document.querySelector<HTMLElement>('[data-target]')!
}

describe('visibleStandIn', () => {
  it('clicks the label wrapped around a hidden radio', () => {
    const radio = mount('<label><input data-target type="radio"> Yes</label>')
    expect(visibleStandIn(radio).tagName).toBe('LABEL')
  })

  it('clicks the label pointing at a hidden checkbox', () => {
    const box = mount('<input data-target id="c" type="checkbox"><label for="c">Agree</label>')
    expect(visibleStandIn(box)).toBe(document.querySelector('label'))
  })

  it('keeps a radio that is visible, and anything that is not a checkbox or radio', () => {
    const radio = mount('<label><input data-target type="radio"> Yes</label>')
    sized(radio, 16)
    expect(visibleStandIn(radio)).toBe(radio)
    const field = mount('<label>Name <input data-target type="text"></label>')
    expect(visibleStandIn(field)).toBe(field)
  })
})

describe('revealOnHover', () => {
  it('accepts a native slider with no size, since its value is set directly', async () => {
    document.body.innerHTML = '<input data-target type="range" min="30" max="600">'
    const slider = document.querySelector<HTMLElement>('[data-target]')!
    sized(slider, 0)
    expect(await revealOnHover(slider)).toBe(true)
  })
})
