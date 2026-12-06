import { mixHex } from '@/lib/colour'
import { centreOf } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'

import type { Rect } from './boxLava'
import {
  between,
  COOL,
  DROPS,
  dropTarget,
  easeIn,
  easeInOut,
  fillDrop,
  HOT,
  LAVA,
  lerp,
  unit,
} from './lavaPaint'
import type { LavaRun } from './lavaPaint'

type Axis = 'x' | 'y'

const FUNNEL_ROWS = 70
const DRAIN_TIME = 0.5
const DRAIN_END = 0.62
const NEAR_ROWS_LAG = 0.42
const DROPS_START = 0.18
const DROP_FLIGHT = 0.4

const SIDES: Record<Axis, { start: 'left' | 'top'; size: 'width' | 'height' }> = {
  x: { start: 'left', size: 'width' },
  y: { start: 'top', size: 'height' },
}

function drainAxis(to: Point, box: Rect): { main: Axis; cross: Axis } {
  const centre = centreOf(box)
  const vertical = Math.abs(centre.y - to.y) >= Math.abs(centre.x - to.x) * 0.6
  return vertical ? { main: 'y', cross: 'x' } : { main: 'x', cross: 'y' }
}

function pointOn(main: Axis, along: number, across: number): Point {
  return main === 'y' ? { x: across, y: along } : { x: along, y: across }
}

export function funnelShape(to: Point, box: Rect, progress: number): Point[] {
  const { main, cross } = drainAxis(to, box)
  const start = box[SIDES[main].start]
  const length = box[SIDES[main].size]
  const crossStart = box[SIDES[cross].start]
  const crossEnd = crossStart + box[SIDES[cross].size]
  const reach = Math.max(Math.abs(start - to[main]), Math.abs(start + length - to[main]), 1)
  const one: Point[] = []
  const other: Point[] = []
  for (let i = 0; i <= FUNNEL_ROWS; i++) {
    const row = start + (i / FUNNEL_ROWS) * length
    const lag = 1 - Math.abs(row - to[main]) / reach
    const rowProgress = unit((progress - lag * NEAR_ROWS_LAG) / (1 - NEAR_ROWS_LAG))
    const along = lerp(to[main], row, easeInOut(rowProgress))
    const spread = easeInOut(unit(rowProgress * 1.25))
    one.push(pointOn(main, along, lerp(to[cross], crossStart, spread)))
    other.push(pointOn(main, along, lerp(to[cross], crossEnd, spread)))
  }
  return one.concat(other.reverse())
}

function heatGradient(ctx: CanvasRenderingContext2D, to: Point, box: Rect, drained: number) {
  const centre = centreOf(box)
  const heat = ctx.createLinearGradient(centre.x, centre.y, to.x, to.y)
  heat.addColorStop(0, COOL)
  heat.addColorStop(0.55, mixHex(COOL, HOT, drained * 0.5))
  heat.addColorStop(1, mixHex(COOL, LAVA, 0.35 + drained * 0.65))
  return heat
}

function fillFunnel(ctx: CanvasRenderingContext2D, to: Point, box: Rect, drained: number) {
  ctx.fillStyle = heatGradient(ctx, to, box, drained)
  ctx.beginPath()
  funnelShape(to, box, 0.999 * (1 - drained) ** 1.1).forEach((point, i) =>
    i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y),
  )
  ctx.closePath()
  ctx.fill()
}

function drainDrops(ctx: CanvasRenderingContext2D, to: Point, box: Rect, t: number) {
  for (const drop of DROPS) {
    const u = unit((t - (DROPS_START - drop.delay)) / DROP_FLIGHT)
    const at = between(dropTarget(drop, box), to, easeIn(u))
    fillDrop(ctx, at, (drop.size / 2) * lerp(0.8, 0.3, u), mixHex(COOL, LAVA, u))
  }
}

export function drainLava(to: Point, box: Rect): LavaRun {
  return {
    step: (_dt, t) => t >= DRAIN_END,
    draw(ctx, t) {
      fillFunnel(ctx, to, box, unit(t / DRAIN_TIME))
      drainDrops(ctx, to, box, t)
    },
  }
}
