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
