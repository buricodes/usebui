import { useEffect, useRef } from 'react'
import type { MotionValue } from 'motion/react'

import { classifyGesture } from '@/browser/gesture/classifyGesture'
import type { GesturePoint } from '@/browser/gesture/classifyGesture'
import { describeElementSnapshot } from '@/browser/gesture/describeElementSnapshot'
import { resolveGestureTarget } from '@/browser/gesture/resolveGestureTarget'
import type { GestureHit } from '@/browser/gesture/resolveGestureTarget'
import { playChime } from '@/services/speech'
import { distance } from '@/lib/geometry'
import type { GestureCandidate } from '@/types/api/models.generated'

const MIN_POINT_SPACING = 2

function toPayload(hits: GestureHit[]): GestureCandidate[] {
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

export function useGestureCapture(
  x: MotionValue<number>,
  y: MotionValue<number>,
  isHeld: boolean,
  onResolved: (candidates: GestureCandidate[]) => void,
) {
  const pointsRef = useRef<GesturePoint[]>([])
  const onResolvedRef = useRef(onResolved)

  useEffect(() => {
    onResolvedRef.current = onResolved
  }, [onResolved])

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
      const candidates = resolveGestureTarget(classification)
      onResolvedRef.current(toPayload(candidates))
    }
  }, [isHeld, x, y])
}
