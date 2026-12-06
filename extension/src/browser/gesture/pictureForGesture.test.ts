import { describe, expect, it } from 'vitest'

import type { Gesture, GestureCandidate } from '@/types/api/models.generated'

import { needsPicture } from './pictureForGesture'

const style = { color: '', backgroundColor: '', fontSize: '', display: '', visibility: '' }
const rect = { left: 0, top: 0, width: 1, height: 1 }

function candidate(text?: string): GestureCandidate {
  return { score: 1, tag: 'div', text, rect, style }
}

function gesture(overrides: Partial<Gesture>): Gesture {
  return { kind: 'region', surface: 'dom', candidates: [], ...overrides }
}

describe('needsPicture', () => {
  it('skips the picture when the page code says what it is', () => {
    expect(needsPicture(gesture({ candidates: [candidate('Pro plan')] }))).toBe(false)
    expect(needsPicture(gesture({ circledText: '$16' }))).toBe(false)
  })

  it('takes one over a video, canvas, image or embed', () => {
    expect(needsPicture(gesture({ surface: 'video', candidates: [candidate('Skip')] }))).toBe(true)
    expect(needsPicture(gesture({ surface: 'mixed' }))).toBe(true)
  })

  it('takes one when nothing readable was found', () => {
    expect(needsPicture(gesture({ candidates: [candidate()] }))).toBe(true)
    expect(needsPicture(gesture({}))).toBe(true)
  })
})
