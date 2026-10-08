import { describe, expect, it } from 'vitest'

import { isPageBusy } from './waitForSettle'

function mount(html: string) {
  document.body.innerHTML = html
  document.querySelectorAll<HTMLElement>('*').forEach((element) => {
    const boxes = element.hasAttribute('data-shown') ? [{}] : []
    element.getClientRects = () => boxes as unknown as DOMRectList
  })
}

describe('isPageBusy', () => {
  it('sees a visible loading marker', () => {
    mount('<div data-shown aria-busy="true"></div>')
    expect(isPageBusy()).toBe(true)
    mount('<progress data-shown></progress>')
    expect(isPageBusy()).toBe(true)
    mount('<div data-shown role="progressbar"></div>')
    expect(isPageBusy()).toBe(true)
  })

  it('ignores hidden spinners and progress bars that show a value', () => {
    mount('<div aria-busy="true"></div>')
    expect(isPageBusy()).toBe(false)
    mount('<progress data-shown value="40" max="100"></progress>')
    expect(isPageBusy()).toBe(false)
    mount('<div data-shown role="progressbar" aria-valuenow="40"></div>')
    expect(isPageBusy()).toBe(false)
  })
})
