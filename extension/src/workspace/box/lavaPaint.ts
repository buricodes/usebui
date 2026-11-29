import { mixHex } from '@/lib/colour'
import { clamp } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'

import type { Rect } from './boxLava'

export type LavaRun = {
  step: (dt: number, t: number) => boolean
  draw: (ctx: CanvasRenderingContext2D, t: number) => void
}

type Drop = { size: number; at: Point; delay: number }

export const COOL = '#000000'
export const LAVA = '#ff9061'
export const HOT = '#ff5a1f'

export const DROPS: Drop[] = [
  { size: 46, at: { x: 0.18, y: 0.22 }, delay: 0 },
  { size: 36, at: { x: 0.52, y: 0.38 }, delay: 0.05 },
  { size: 30, at: { x: 0.82, y: 0.18 }, delay: 0.1 },
  { size: 24, at: { x: 0.3, y: 0.76 }, delay: 0.14 },
  { size: 18, at: { x: 0.72, y: 0.82 }, delay: 0.18 },
]

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const unit = (t: number) => clamp(t, 0, 1)
export const easeIn = (t: number) => t * t * t
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const backOut = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

export const between = (from: Point, to: Point, t: number): Point => ({
  x: lerp(from.x, to.x, t),
  y: lerp(from.y, to.y, t),
})

export function coolingColour(t: number): string {
  return t < 0.3 ? mixHex(LAVA, HOT, t / 0.3) : mixHex(HOT, COOL, (t - 0.3) / 0.5)
}

export function dropTarget(drop: Drop, box: Rect): Point {
  return { x: box.left + box.width * drop.at.x, y: box.top + box.height * drop.at.y }
}

export function fillDrop(ctx: CanvasRenderingContext2D, at: Point, radius: number, colour: string) {
  ctx.fillStyle = colour
  ctx.beginPath()
  ctx.arc(at.x, at.y, Math.max(0, radius), 0, Math.PI * 2)
  ctx.fill()
}

export function fillRounded(ctx: CanvasRenderingContext2D, area: Rect, radius: number) {
  const width = Math.abs(area.width)
  const height = Math.abs(area.height)
  ctx.beginPath()
  ctx.roundRect(
    area.left,
    area.top,
    width,
    height,
    Math.max(0, Math.min(radius, width / 2, height / 2)),
  )
  ctx.fill()
}
