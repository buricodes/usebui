import { prepareScreenForCapture } from '@/browser/dom'
import { withTimeout } from '@/lib/timing'
import { requestGesturePictures } from '@/services/gesture/gesturePictureClient'
import type { RefObject } from 'react'

import type { Gesture } from '@/types/api/models.generated'

import type { GestureClassification, GesturePoint } from './classifyGesture'

function isUnreadable(gesture: Gesture): boolean {
  if (gesture.circledText) return false
  return gesture.candidates.every(
    (candidate) => !candidate.text && !candidate.value && !candidate.url,
  )
}

export function needsPicture(gesture: Gesture): boolean {
  return gesture.surface !== 'dom' || isUnreadable(gesture)
}

function areaOf(classification: GestureClassification) {
  if (classification.kind === 'point') {
    return { left: classification.x, top: classification.y, width: 0, height: 0 }
  }
  if (classification.kind === 'none') return null
  return classification.rect
}

async function takePictures(
  gesture: Gesture,
  classification: GestureClassification,
  path: GesturePoint[],
): Promise<void> {
  const area = areaOf(classification)
  if (!area) return
  const restore = await prepareScreenForCapture()
  try {
    const pictures = await requestGesturePictures(area, path)
    if (!pictures) return
    gesture.closeUp = pictures.closeUp
    gesture.overview = pictures.overview
  } finally {
    restore()
  }
}

const PICTURE_WAIT_MS = 800
const pending = new Set<Promise<void>>()

export function attachPictures(
  gesture: Gesture,
  classification: GestureClassification,
  path: GesturePoint[],
) {
  const taking = takePictures(gesture, classification, path).catch(() => undefined)
  pending.add(taking)
  void taking.finally(() => pending.delete(taking))
}

export async function takeGestures(gesturesRef: RefObject<Gesture[]>): Promise<Gesture[]> {
  if (pending.size > 0) await withTimeout(Promise.all(pending), PICTURE_WAIT_MS)
  const gestures = gesturesRef.current
  gesturesRef.current = []
  return gestures
}
