import type { Point } from '@/lib/geometry'

export function isPointInPolygon(px: number, py: number, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (!a || !b) continue
    const crosses = a.y > py !== b.y > py
    if (!crosses) continue
    const intersectX = ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x
    if (px < intersectX) inside = !inside
  }
  return inside
}
