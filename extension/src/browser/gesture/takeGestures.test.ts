import { describe, expect, it } from 'vitest'

import type { Gesture } from '@/types/api/models.generated'

import { takeGestures } from './pictureForGesture'

describe('takeGestures', () => {
  it('hands over the gestures and clears them for the next question', async () => {
    const gesture: Gesture = { kind: 'point', surface: 'dom', candidates: [] }
    const ref = { current: [gesture] }
    expect(await takeGestures(ref)).toEqual([gesture])
    expect(ref.current).toEqual([])
  })
})
