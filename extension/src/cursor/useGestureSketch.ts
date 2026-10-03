import { useEffect, useRef } from 'react'
import type { MotionValue } from 'motion/react'

import { Annotator } from '@/annotation/Annotator'
import type { PenPoint } from '@/annotation/Annotator'
import { distance } from '@/lib/geometry'

const MIN_POINT_SPACING = 5
const SMOOTHING_RADIUS = 2
const SKETCH_FADE_DELAY_MS = 600

function smoothed(points: PenPoint[]): PenPoint[] {
  return points.map((point, i) => {
    if (i === 0 || i === points.length - 1) return point
    const neighbours = points.slice(Math.max(0, i - SMOOTHING_RADIUS), i + SMOOTHING_RADIUS + 1)
    return {
      x: neighbours.reduce((sum, p) => sum + p.x, 0) / neighbours.length,
      y: neighbours.reduce((sum, p) => sum + p.y, 0) / neighbours.length,
    }
  })
}

export function useGestureSketch(
  x: MotionValue<number>,
  y: MotionValue<number>,
  isDrawing: boolean,
  isBuiQuiet: boolean,
) {
  const annotatorRef = useRef<Annotator | null>(null)

  useEffect(() => () => annotatorRef.current?.destroy(), [])

  useEffect(() => {
    if (!isDrawing) return
    annotatorRef.current ??= new Annotator()
    const { update } = annotatorRef.current.liveStroke()
    const points: PenPoint[] = []
    let rafId = requestAnimationFrame(function tick() {
      const point = { x: x.get(), y: y.get() }
      const last = points[points.length - 1]
      if (!last || distance(point, last) >= MIN_POINT_SPACING) {
        points.push(point)
        update(smoothed(points))
      }
      rafId = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(rafId)
  }, [isDrawing, x, y])

  useEffect(() => {
    if (isDrawing || !isBuiQuiet) return
    const timer = setTimeout(() => {
      const annotator = annotatorRef.current
      if (annotator) [...annotator.items].forEach((item) => annotator.fade(item))
    }, SKETCH_FADE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [isDrawing, isBuiQuiet])
}
