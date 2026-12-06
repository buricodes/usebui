import { afterEach, describe, expect, it } from 'vitest'

import { refForElement, resolveByRef } from './domTree'

afterEach(() => document.body.replaceChildren())

function row(name: string): HTMLElement {
  const container = document.createElement('div')
  container.setAttribute('role', 'row')
  const box = document.createElement('div')
  box.setAttribute('role', 'checkbox')
  box.setAttribute('aria-label', name)
  container.append(box)
  document.body.append(container)
  return box
}

describe('resolveByRef', () => {
  it('finds the live copy when the page rebuilt the element', () => {
    const first = row('unread, GitHub, Re: Delete PRs')
    const ref = refForElement(first)
    const rebuilt = first.cloneNode(true) as HTMLElement
    first.replaceWith(rebuilt)
    expect(resolveByRef(ref)).toBe(rebuilt)
  })

  it('does not guess when two live elements look the same', () => {
    const first = row('Mark as read')
    const ref = refForElement(first)
    first.remove()
    row('Mark as read')
    row('Mark as read')
    expect(resolveByRef(ref)).toBe(first)
  })
})
