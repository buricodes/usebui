import type { Point } from '@/lib/geometry'

import { currentBox, startPoint } from './boxLava'
import { drainLava } from './lavaDrain'
import type { LavaRun } from './lavaPaint'
import { pourLava } from './lavaPour'
import { playLavaClose, playLavaOpen } from './lavaSound'

const MAX_PIXEL_RATIO = 2
const LONGEST_FRAME = 0.04
const CLEAR_AFTER_POUR_MS = 400

function prepare(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const scale = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1)
  canvas.width = window.innerWidth * scale
  canvas.height = window.innerHeight * scale
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  return ctx
}

function play(canvas: HTMLCanvasElement, run: LavaRun, finished: () => void): () => void {
  const ctx = prepare(canvas)
  if (!ctx) {
    finished()
    return () => {}
  }
  let frame = 0
  let last = performance.now()
  let elapsed = 0
  const tick = (now: number) => {
    const dt = Math.min(LONGEST_FRAME, (now - last) / 1000)
    last = now
    elapsed += dt
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
    const done = run.step(dt, elapsed)
    run.draw(ctx, elapsed)
    if (done) return finished()
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

function clearSoon(canvas: HTMLCanvasElement) {
  window.setTimeout(
    () => canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height),
    CLEAR_AFTER_POUR_MS,
  )
}

export function runLava(
  canvas: HTMLCanvasElement,
  opening: boolean,
  cursor: () => Point,
  drained: () => void,
): () => void {
  const box = currentBox()
  const point = startPoint(cursor(), box)
  if (!opening) {
    playLavaClose()
    return play(canvas, drainLava(point, box), drained)
  }
  playLavaOpen()
  return play(canvas, pourLava(point, box), () => clearSoon(canvas))
}
