import type { Point } from '@/lib/geometry'

type Size = { width: number; height: number }

export function shotToViewport(point: Point, shot: Size, viewport: Size): Point {
  return {
    x: Math.round((point.x * viewport.width) / shot.width),
    y: Math.round((point.y * viewport.height) / shot.height),
  }
}

export function dragPath(from: Point, to: Point, steps: number): Point[] {
  return Array.from({ length: steps }, (_, index) => {
    const share = (index + 1) / steps
    return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
  })
}

export function hasPoint(x: number | undefined, y: number | undefined): boolean {
  return Number.isFinite(x) && Number.isFinite(y)
}

export function scrolledPoint(point: Point, scrollThen: Point, scrollNow: Point): Point {
  return { x: point.x + scrollThen.x - scrollNow.x, y: point.y + scrollThen.y - scrollNow.y }
}
