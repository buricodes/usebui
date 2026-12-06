import type { Variants } from 'motion/react'

import type { Point } from '@/lib/geometry'

export type Rect = { left: number; top: number; width: number; height: number }

const GAP = 16
const MAX_WIDTH = 900
const MAX_HEIGHT = 680

export function boxRect(viewport: { width: number; height: number }): Rect {
  const width = Math.min(MAX_WIDTH, viewport.width - GAP * 2)
  const height = Math.min(MAX_HEIGHT, viewport.height - GAP * 2)
  return { left: viewport.width - GAP - width, top: viewport.height - GAP - height, width, height }
}

export function currentBox(): Rect {
  return boxRect({ width: window.innerWidth, height: window.innerHeight })
}

export function startPoint(origin: Point, box: Rect): Point {
  if (origin.x > 0 || origin.y > 0) return origin
  return { x: box.left + box.width, y: box.top + box.height }
}

export const LAVA_CONTENT: Variants = {
  hidden: { opacity: 0, scale: 0.98, filter: 'blur(10px)' },
  open: {
    opacity: 1,
    scale: 1,
    filter: 'blur(0px)',
    transition: { delay: 0.62, duration: 0.3, ease: 'easeOut' },
    transitionEnd: { filter: 'none' },
  },
  gone: { opacity: 0, scale: 0.98, filter: 'blur(8px)', transition: { duration: 0.12 } },
}

export const PLAIN_CONTENT: Variants = {
  hidden: { opacity: 0 },
  open: { opacity: 1, transition: { duration: 0.2 } },
  gone: { opacity: 0, transition: { duration: 0.15 } },
}
