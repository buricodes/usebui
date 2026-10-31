import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { MotionValue } from 'motion/react'

import { classifyGesture } from '@/browser/gesture/classifyGesture'
import type { GesturePoint } from '@/browser/gesture/classifyGesture'
import { keepGesture } from '@/browser/gesture/keepGesture'
import { attachPictures, needsPicture } from '@/browser/gesture/pictureForGesture'
import { describeElementSnapshot } from '@/browser/gesture/describeElementSnapshot'
import { readGesture } from '@/browser/gesture/resolveGestureTarget'
import type { GestureHit, GestureReading } from '@/browser/gesture/resolveGestureTarget'
import { playChime } from '@/services/speech'
import { distance } from '@/lib/geometry'
import type { Gesture, GestureCandidate, GestureKind } from '@/types/api/models.generated'

const MIN_POINT_SPACING = 2

function toCandidates(hits: GestureHit[]): GestureCandidate[] {
  return hits.map((hit) => {
    const { role, value, url, ...snapshot } = describeElementSnapshot(hit.element)
    return {
      ...snapshot,
      score: Number(hit.score.toFixed(3)),
      role: role ?? undefined,
      value: value ?? undefined,
      url: url ?? undefined,
    }
  })
}

function toGesture(kind: GestureKind, reading: GestureReading): Gesture {
  return {
    kind,
    surface: reading.surface,
    circledText: reading.circledText || undefined,
    videoTime: reading.videoTime,
    candidates: toCandidates(reading.hits),
  }
}

export function useGestureCapture(
  x: MotionValue<number>,
  y: MotionValue<number>,
  isHeld: boolean,
  isListening: boolean,
): RefObject<Gesture[]> {
  const pointsRef = useRef<GesturePoint[]>([])
  const gesturesRef = useRef<Gesture[]>([])

  useEffect(() => {
    if (isListening) gesturesRef.current = []
  }, [isListening])

  useEffect(() => {
    if (!isHeld) return

    void playChime('gesture')
    pointsRef.current = []
    let rafId = requestAnimationFrame(function tick() {
      const cx = x.get()
      const cy = y.get()
      const last = pointsRef.current[pointsRef.current.length - 1]
      if (!last || distance({ x: cx, y: cy }, last) >= MIN_POINT_SPACING) {
        pointsRef.current = [...pointsRef.current, { x: cx, y: cy, t: performance.now() }]
      }
      rafId = requestAnimationFrame(tick)
    })

    return () => {
      cancelAnimationFrame(rafId)

      const classification = classifyGesture(pointsRef.current)
      if (classification.kind === 'none') return
      const reading = readGesture(classification)
      if (!reading) return
      const gesture = toGesture(classification.kind, reading)
      gesturesRef.current = keepGesture(gesturesRef.current, gesture)
      if (needsPicture(gesture)) attachPictures(gesture, classification, pointsRef.current)
    }
  }, [isHeld, x, y])

  return gesturesRef
}
