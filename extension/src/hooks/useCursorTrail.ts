import { useEffect, useRef, useState } from 'react'
import type { MotionValue } from 'motion/react'

export const TRAIL_TTL_MS = 400
const MIN_POINT_SPACING = 4

export type TrailPoint = { x: number; y: number; t: number }

// INFO: follows the user's real mouse position — this is how they gesture "I mean this" to Bui,
// not a decoration on Bui's own animated cursor.
export function useCursorTrail(x: MotionValue<number>, y: MotionValue<number>, isActive: boolean) {
  const [points, setPoints] = useState<TrailPoint[]>([])
  const pointsRef = useRef<TrailPoint[]>([])
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    function tick() {
      const now = performance.now()

      if (isActive) {
        const last = pointsRef.current[pointsRef.current.length - 1]
        const cx = x.get()
        const cy = y.get()
        if (!last || Math.hypot(cx - last.x, cy - last.y) >= MIN_POINT_SPACING) {
          pointsRef.current = [...pointsRef.current, { x: cx, y: cy, t: now }]
        }
      }

      const pruned = pointsRef.current.filter((point) => now - point.t <= TRAIL_TTL_MS)
      if (pruned.length !== pointsRef.current.length) pointsRef.current = pruned
      setPoints(pointsRef.current)

      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [x, y, isActive])

  return points
}
