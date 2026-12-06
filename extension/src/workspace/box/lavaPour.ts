import type { Point } from '@/lib/geometry'

import type { Rect } from './boxLava'
import {
  backOut,
  between,
  coolingColour,
  DROPS,
  dropTarget,
  fillDrop,
  fillRounded,
  lerp,
  unit,
} from './lavaPaint'
import type { LavaRun } from './lavaPaint'

type Spring = { x: number; v: number; to: number; stiffness: number; damping: number }
type Edge = 'left' | 'top' | 'width' | 'height'

const SEED_SIZE = 14
const BOX_RADIUS = 28
const BLOB_RADIUS = 160
const SETTLE_AFTER = 0.9
const COOLED_BY = 0.8
const DROP_FLIGHT = 0.65
const SPRING_STEPS = 6

const EDGES: Record<Edge, { stiffness: number; damping: number; wait: number }> = {
  left: { stiffness: 170, damping: 17, wait: 0.06 },
  top: { stiffness: 170, damping: 16, wait: 0.06 },
  width: { stiffness: 230, damping: 14, wait: 0.08 },
  height: { stiffness: 150, damping: 12, wait: 0.14 },
}

function stepSpring(spring: Spring, dt: number) {
  const h = dt / SPRING_STEPS
  for (let i = 0; i < SPRING_STEPS; i++) {
    spring.v += (-spring.stiffness * (spring.x - spring.to) - spring.damping * spring.v) * h
    spring.x += spring.v * h
  }
}

const isSettled = (spring: Spring) => Math.abs(spring.x - spring.to) < 1 && Math.abs(spring.v) < 12

function edgeSpring(edge: Edge, from: number, box: Rect): Spring {
  const { stiffness, damping } = EDGES[edge]
  return { x: from, v: 0, to: box[edge], stiffness, damping }
}

function seedBody(from: Point, box: Rect): Record<Edge, Spring> {
  const half = SEED_SIZE / 2
  return {
    left: edgeSpring('left', from.x - half, box),
    top: edgeSpring('top', from.y - half, box),
    width: edgeSpring('width', SEED_SIZE, box),
    height: edgeSpring('height', SEED_SIZE, box),
  }
}

function blobRadius(t: number): number {
  if (t < 0.3) return lerp(SEED_SIZE / 2, BLOB_RADIUS, t / 0.3)
  return lerp(BLOB_RADIUS, BOX_RADIUS, unit((t - 0.3) / 0.45))
}

function dropScale(u: number): number {
  return u < 0.2 ? lerp(0, 1.3, u / 0.2) : lerp(1.3, 0.8, (u - 0.2) / 0.8)
}

function pourDrops(ctx: CanvasRenderingContext2D, from: Point, box: Rect, t: number) {
  for (const drop of DROPS) {
    const u = unit((t - drop.delay) / DROP_FLIGHT)
    const at = between(from, dropTarget(drop, box), backOut(u))
    fillDrop(ctx, at, (drop.size / 2) * dropScale(u), coolingColour(u))
  }
}

export function pourLava(from: Point, box: Rect): LavaRun {
  const body = seedBody(from, box)
  const edges = Object.keys(body) as Edge[]
  return {
    step(dt, t) {
      for (const edge of edges) if (t > EDGES[edge].wait) stepSpring(body[edge], dt)
      return t > SETTLE_AFTER && edges.every((edge) => isSettled(body[edge]))
    },
    draw(ctx, t) {
      ctx.fillStyle = coolingColour(t / COOLED_BY)
      fillRounded(
        ctx,
        { left: body.left.x, top: body.top.x, width: body.width.x, height: body.height.x },
        blobRadius(t),
      )
      pourDrops(ctx, from, box, t)
    },
  }
}
