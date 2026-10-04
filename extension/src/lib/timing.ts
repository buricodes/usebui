import { clamp } from './geometry'

export const CURSOR_ANTICIPATE_DURATION_MS = 60

const MIN_GLIDE_MS = 120
const MAX_GLIDE_MS = 380
const GLIDE_PX_PER_MS = 2.5

export function glideDurationMs(distancePx: number): number {
  return Math.round(clamp(distancePx / GLIDE_PX_PER_MS, MIN_GLIDE_MS, MAX_GLIDE_MS))
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export const TIMED_OUT = Symbol('timed-out')

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  return Promise.race([
    promise,
    new Promise<typeof TIMED_OUT>((resolve) => setTimeout(() => resolve(TIMED_OUT), ms)),
  ])
}
