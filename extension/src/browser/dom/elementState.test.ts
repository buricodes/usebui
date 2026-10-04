import { describe, expect, it } from 'vitest'

import { isSwitchedOn } from './elementState'

function element(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLElement
}

describe('isSwitchedOn', () => {
  it('reads a native checkbox', () => {
    const box = element('<input type="checkbox" checked>')
    expect(isSwitchedOn(box)).toBe(true)
    ;(box as HTMLInputElement).checked = false
    expect(isSwitchedOn(box)).toBe(false)
  })

  it('reads a switch and a toggle button from their ARIA state', () => {
    expect(isSwitchedOn(element('<button role="switch" aria-checked="true">Dark</button>'))).toBe(
      true,
    )
    expect(isSwitchedOn(element('<button role="switch" aria-checked="false">Dark</button>'))).toBe(
      false,
    )
    expect(isSwitchedOn(element('<button aria-pressed="true">Bold</button>'))).toBe(true)
  })
})
