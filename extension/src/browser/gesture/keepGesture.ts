import type { Gesture } from '@/types/api/models.generated'

const MAX_GESTURES = 3

export function keepGesture(gestures: Gesture[], gesture: Gesture): Gesture[] {
  return [...gestures, gesture].slice(-MAX_GESTURES)
}
