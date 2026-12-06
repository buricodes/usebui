import { pathLength } from '@/lib/geometry'

export type GesturePoint = { x: number; y: number; t: number }

export type GestureRect = { left: number; top: number; width: number; height: number }

export type GestureClassification =
  | { kind: 'none' }
  | { kind: 'point'; x: number; y: number }
  | { kind: 'region'; rect: GestureRect; polygon: GesturePoint[] }
  | { kind: 'line'; rect: GestureRect; path: GesturePoint[] }

const MIN_STROKE_DIAGONAL_PX = 24
const REGION_PATH_RATIO_THRESHOLD = 2

export function boundingBox(points: GesturePoint[]): GestureRect {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    if (point.x < minX) minX = point.x
    if (point.x > maxX) maxX = point.x
    if (point.y < minY) minY = point.y
    if (point.y > maxY) maxY = point.y
  }
  return { left: minX, top: minY, width: maxX - minX, height: maxY - minY }
}

export function classifyGesture(points: GesturePoint[]): GestureClassification {
  const last = points[points.length - 1]
  if (!last) return { kind: 'none' }

  const rect = boundingBox(points)
  const diagonal = Math.hypot(rect.width, rect.height)
  if (diagonal < MIN_STROKE_DIAGONAL_PX) return { kind: 'point', x: last.x, y: last.y }

  if (pathLength(points) / diagonal >= REGION_PATH_RATIO_THRESHOLD) {
    return { kind: 'region', rect, polygon: points }
  }
  return { kind: 'line', rect, path: points }
}
