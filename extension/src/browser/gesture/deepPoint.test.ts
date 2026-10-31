import { describe, expect, it } from 'vitest'

import { textRoots } from './deepPoint'

describe('textRoots', () => {
  it('keeps the topmost element under each sample and drops nested repeats', () => {
    const body = document.createElement('body')
    const paragraph = document.createElement('p')
    const word = document.createElement('span')
    const other = document.createElement('div')
    paragraph.append(word)
    body.append(paragraph, other)

    const roots = textRoots(
      [[word, paragraph, body], [paragraph, body], [other, body], [body]],
      new Set(['BODY']),
    )
    expect(roots).toEqual([paragraph, other])
  })
})
