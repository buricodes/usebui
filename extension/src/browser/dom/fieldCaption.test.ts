import { describe, expect, it } from 'vitest'

import { fieldCaption } from './fields'

describe('fieldCaption', () => {
  it('prefers the caption shown next to a field over its example placeholder', () => {
    document.body.innerHTML = '<div><span>Price</span><input id="f" placeholder="10.99"></div>'
    expect(fieldCaption(document.getElementById('f')!)).toBe('Price')
  })

  it('keeps a real label', () => {
    document.body.innerHTML =
      '<label for="f">Email</label><input id="f" placeholder="you@example.com">'
    expect(fieldCaption(document.getElementById('f')!)).toBe('Email')
  })
})
