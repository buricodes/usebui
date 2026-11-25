import type { Box, Point } from '@/lib/geometry'

export const DISPATCH_TAIL_MS = 400
const TARGET_SLACK_PX = 14
const POINT_RING_PX = 44

const BUI_KEYS = new Set(['Control', 'Meta', 'Shift', 'Alt', 'Escape'])
const POINTER_INPUT = new Set(['pointerdown', 'wheel'])

type InputSample = { type: string; isTrusted: boolean; key?: string }

export function createDispatchWindows(now: () => number) {
  let running = 0
  let quietFrom = 0
  return {
    begin() {
      running += 1
    },
    end() {
      running = Math.max(0, running - 1)
      quietFrom = now() + DISPATCH_TAIL_MS
    },
    isBuiDispatching: () => running > 0 || now() < quietFrom,
  }
}

export function isUsersInput(sample: InputSample, buiDispatching: boolean): boolean {
  if (!sample.isTrusted || buiDispatching) return false
  if (sample.type === 'keydown') return !BUI_KEYS.has(sample.key ?? '')
  return POINTER_INPUT.has(sample.type)
}

type RectLike = { left: number; top: number; width: number; height: number }

export function ringBox(rect: RectLike | null, point: Point): Box {
  if (rect && rect.width > 0 && rect.height > 0) {
    return {
      left: rect.left,
      top: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
    }
  }
  const half = POINT_RING_PX / 2
  return {
    left: point.x - half,
    top: point.y - half,
    right: point.x + half,
    bottom: point.y + half,
  }
}

export function hitsTarget(box: Box, point: Point, slack = TARGET_SLACK_PX): boolean {
  return (
    point.x >= box.left - slack &&
    point.x <= box.right + slack &&
    point.y >= box.top - slack &&
    point.y <= box.bottom + slack
  )
}
