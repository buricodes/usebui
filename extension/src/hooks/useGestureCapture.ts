import { useEffect, useRef } from 'react'
import type { MotionValue } from 'motion/react'

import { classifyGesture } from '@/browser/gesture/classifyGesture'
import type { GesturePoint } from '@/browser/gesture/classifyGesture'
import { describeElementSnapshot } from '@/browser/gesture/describeElementSnapshot'
import type { ElementSnapshot } from '@/browser/gesture/describeElementSnapshot'
import { resolveGestureTarget } from '@/browser/gesture/resolveGestureTarget'
import type { GestureCandidate } from '@/browser/gesture/resolveGestureTarget'
import { playChime } from '@/services/tts'
import { distance } from '@/lib/geometry'

const MIN_POINT_SPACING = 2

export type GestureCandidatePayload = ElementSnapshot & { score: number }

function toPayload(candidates: GestureCandidate[]): GestureCandidatePayload[] {
  return candidates.map((candidate) => ({
    score: Number(candidate.score.toFixed(3)),
    ...describeElementSnapshot(candidate.element),
  }))
}

export function useGestureCapture(
  x: MotionValue<number>,
  y: MotionValue<number>,
  isHeld: boolean,
  onResolved: (candidates: GestureCandidatePayload[]) => void,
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
