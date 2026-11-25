import { useSyncExternalStore } from 'react'

import { scrolledPoint } from './coords'
import { ringBox } from './takeover'
import type { Box, Point } from '@/lib/geometry'

type TargetRing = { id: string; element: HTMLElement | null; point: Point; scroll: Point }

function scrollNow(): Point {
  return { x: window.scrollX, y: window.scrollY }
}

let current: TargetRing | null = null
const listeners = new Set<() => void>()

function publish(next: TargetRing | null) {
  current = next
  listeners.forEach((listener) => listener())
}

export function showTargetRing(element: HTMLElement | null, point: Point): void {
  publish({ id: crypto.randomUUID(), element, point, scroll: scrollNow() })
}

export function clearTargetRing(): void {
  if (current) publish(null)
}

export function targetRingBox(ring: TargetRing | null = current): Box | null {
  if (!ring) return null
  const rect = ring.element?.isConnected ? ring.element.getBoundingClientRect() : null
  return ringBox(rect, scrolledPoint(ring.point, ring.scroll, scrollNow()))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTargetRing(): TargetRing | null {
  return useSyncExternalStore(subscribe, () => current)
}
