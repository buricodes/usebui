import { afterEach, describe, expect, it } from 'vitest'

import { pasteRich, pasteTarget, plainFromHtml } from './pasteRich'

const TABLE =
  '<table><tr><th>Name</th><th>Price</th></tr><tr><td>Kakashi</td><td>2984</td></tr></table>'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('plainFromHtml', () => {
  it('turns a table into tab separated rows', () => {
    expect(plainFromHtml(TABLE)).toBe('Name\tPrice\nKakashi\t2984')
  })

  it('puts each heading, paragraph and list item on its own line', () => {
    expect(
      plainFromHtml('<h1>Picks</h1><p>Three figures.</p><ul><li>One</li><li>Two</li></ul>'),
    ).toBe('Picks\nThree figures.\nOne\nTwo')
  })
})

describe('pasteRich', () => {
  it('hands the page the formatted html and the plain text, like a real paste', () => {
    const editor = document.createElement('div')
    editor.contentEditable = 'true'
    document.body.append(editor)
    const seen: string[] = []
    editor.addEventListener('paste', (event) => {
      seen.push(event.clipboardData?.getData('text/html') ?? '')
      seen.push(event.clipboardData?.getData('text/plain') ?? '')
      event.preventDefault()
    })
    expect(pasteRich(editor, TABLE)).toBe('handled')
    expect(seen).toEqual([TABLE, 'Name\tPrice\nKakashi\t2984'])
  })
})

describe('pasteTarget', () => {
  it('pastes where the focus is', () => {
    const input = document.createElement('textarea')
    document.body.append(input)
    input.focus()
    expect(pasteTarget()).toBe(input)
  })

  it('finds nothing when nothing is focused', () => {
    expect(pasteTarget()).toBeNull()
  })
})
