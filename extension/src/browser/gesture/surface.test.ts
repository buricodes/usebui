import { describe, expect, it } from 'vitest'

import { surfaceOf, surfaceOfStack, videoTimeIn } from './surface'

function element(tag: string, text = ''): Element {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  return node
}

describe('surfaceOfStack', () => {
  it('sees a video under an empty overlay', () => {
    expect(surfaceOfStack([element('div'), element('video'), element('body')])).toBe('video')
  })

  it('stops at text above the media', () => {
    expect(surfaceOfStack([element('span', 'Skip ad'), element('video')])).toBe('dom')
  })
})

describe('surfaceOf', () => {
  const canvas = [element('canvas')]
  const text = [element('p', 'Price')]
  const image = [element('img')]

  it('is the page when media is rare', () => {
    expect(surfaceOf([text, text, text, text, canvas])).toBe('dom')
  })

  it('names one kind when it dominates', () => {
    expect(surfaceOf([canvas, canvas, canvas, text])).toBe('canvas')
  })

  it('is mixed when no kind dominates', () => {
    expect(surfaceOf([canvas, image, text, text])).toBe('mixed')
  })
})

describe('videoTimeIn', () => {
  it('reads the playing time to a tenth of a second', () => {
    const video = document.createElement('video')
    Object.defineProperty(video, 'currentTime', { value: 83.46 })
    expect(videoTimeIn([[element('div'), video]])).toBe(83.5)
    expect(videoTimeIn([[element('div')]])).toBeUndefined()
  })
})
