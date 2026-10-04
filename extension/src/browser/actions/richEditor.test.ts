import { describe, expect, it } from 'vitest'

import { isRichEditor } from './richEditor'

function element(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLElement
}

describe('isRichEditor', () => {
  it('spots a typing box whose text is invisible, as code editors use', () => {
    expect(isRichEditor(element('<textarea style="color: transparent"></textarea>'))).toBe(true)
    expect(isRichEditor(element('<textarea style="color: rgba(0, 0, 0, 0)"></textarea>'))).toBe(
      true,
    )
  })

  it('spots an editable region', () => {
    expect(isRichEditor(element('<div contenteditable="true"></div>'))).toBe(true)
  })

  it('leaves buttons alone', () => {
    expect(isRichEditor(element('<button>Go</button>'))).toBe(false)
  })
})
