import { resolveActionTarget } from '@/browser/actions/actionTarget'
import { elementAtPoint } from '@/browser/context/domTree'
import type { Point } from '@/lib/geometry'
import type { ShotSize } from '@/services/act/protocol'

import { hasPoint, shotToViewport } from './coords'
import { REF_NOT_FOUND } from './doneLog'
import { viewportPoint } from './trustedPage'

export type StepTarget = { element: HTMLElement | null; point: Point; ref?: string }

type TargetSpec = { ref?: string; x?: number; y?: number }

const NO_TARGET = 'no target given'
const NO_SHOT = 'no screenshot to place it on'

export function targetOf(spec: TargetSpec, shot: ShotSize | undefined): StepTarget | string {
  if (spec.ref) {
    const element = resolveActionTarget(spec.ref)
    return element ? { element, point: viewportPoint(element), ref: spec.ref } : REF_NOT_FOUND
  }
  if (!hasPoint(spec.x, spec.y)) return NO_TARGET
  if (!shot) return NO_SHOT
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const point = shotToViewport({ x: spec.x!, y: spec.y! }, shot, viewport)
  return { element: elementAtPoint(point.x, point.y), point }
}

export function refreshed(target: StepTarget): StepTarget {
  return target.element && target.ref ? { ...target, point: viewportPoint(target.element) } : target
}
