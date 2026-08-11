export type GesturePoint = { x: number; y: number; t: number }

export type GestureClassification =
  | { kind: 'none' }
  | { kind: 'point'; x: number; y: number }
  | {
      kind: 'region'
      rect: { left: number; top: number; width: number; height: number }
      polygon: GesturePoint[]
    }

const MIN_REGION_DIAGONAL_PX = 24
const REGION_PATH_RATIO_THRESHOLD = 2

function boundingBox(points: GesturePoint[]) {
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

function pathLength(points: GesturePoint[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const current = points[i]
    const previous = points[i - 1]
    if (!current || !previous) continue
    total += Math.hypot(current.x - previous.x, current.y - previous.y)
  }
  return total
}

export function classifyGesture(points: GesturePoint[]): GestureClassification {
  const last = points[points.length - 1]
  if (!last) return { kind: 'none' }
  if (points.length === 1) return { kind: 'point', x: last.x, y: last.y }

  const box = boundingBox(points)
  const diagonal = Math.hypot(box.width, box.height)
  if (diagonal < MIN_REGION_DIAGONAL_PX) return { kind: 'point', x: last.x, y: last.y }

  const ratio = pathLength(points) / diagonal
  if (ratio >= REGION_PATH_RATIO_THRESHOLD) return { kind: 'region', rect: box, polygon: points }

  return { kind: 'point', x: last.x, y: last.y }
}
