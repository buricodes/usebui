export type Point = { x: number; y: number }
export type Box = { left: number; top: number; right: number; bottom: number }

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function pathLength(points: Point[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) total += distance(points[i]!, points[i - 1]!)
  return total
}

export function boxArea(box: Box): number {
  return Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top)
}

export function overlapArea(a: Box, b: Box): number {
  return boxArea({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  })
}

export function centreOf(rect: {
  left: number
  top: number
  width: number
  height: number
}): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

export function viewportBox(): Box {
  return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
}

export function isPartlyOnScreen(box: Box): boolean {
  return (
    box.right > 0 && box.bottom > 0 && box.left < window.innerWidth && box.top < window.innerHeight
  )
}

export function isFullyOnScreen(box: Box): boolean {
  return (
    box.top >= 0 &&
    box.left >= 0 &&
    box.bottom <= window.innerHeight &&
    box.right <= window.innerWidth
  )
}

export function scaledToWidth(
  width: number,
  height: number,
  maxWidth: number,
): { width: number; height: number } {
  if (width <= maxWidth) return { width, height }
  return { width: maxWidth, height: Math.round((height * maxWidth) / width) }
}
