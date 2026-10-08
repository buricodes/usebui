import { describe, expect, it } from 'vitest'

import { refForElement } from '@/browser/context/domTree'

import { linksOfRefs } from './research'

describe('linksOfRefs', () => {
  it('finds the link of a card, whether the ref is the link, inside it or around it', () => {
    document.body.innerHTML = `
      <a id="a" href="https://example.com/hotel/one">One</a>
      <a href="https://example.com/hotel/two"><span id="b">Two</span></a>
      <div id="c"><h3>Three</h3><a href="https://example.com/hotel/three">See</a></div>
      <button id="d">No link</button>`
    const refs = ['a', 'b', 'c', 'd'].map((id) => refForElement(document.getElementById(id)!))
    expect(linksOfRefs(refs)).toEqual([
      'https://example.com/hotel/one',
      'https://example.com/hotel/two',
      'https://example.com/hotel/three',
    ])
  })

  it('reads each page once', () => {
    document.body.innerHTML = '<a id="a" href="https://example.com/x">X</a>'
    const ref = refForElement(document.getElementById('a')!)
    expect(linksOfRefs([ref, ref])).toEqual(['https://example.com/x'])
  })
})
