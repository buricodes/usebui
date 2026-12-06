import { describe, expect, it } from 'vitest'

import { isVisible } from './visibility'

function transparent(html: string): HTMLElement {
  document.body.innerHTML = html
  const element = document.querySelector<HTMLElement>('[data-target]')!
  Object.defineProperty(element, 'offsetParent', { get: () => document.body })
  element.getBoundingClientRect = () => ({ width: 200, height: 20 }) as DOMRect
  return element
}

describe('isVisible', () => {
  it('keeps a transparent range input drawn over a custom slider', () => {
    const range = transparent('<input data-target type="range" style="opacity: 0">')
    expect(isVisible(range)).toBe(true)
  })

  it('still hides other transparent elements', () => {
    const button = transparent('<button data-target style="opacity: 0">Go</button>')
    expect(isVisible(button)).toBe(false)
  })
})
