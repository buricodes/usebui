import type { ActKind, ActStep } from '@/types/api/models.generated'

export type StepPlace = 'voice' | 'page' | 'tab' | 'clock' | 'stop'

const PLACES: Record<ActKind, StepPlace> = {
  say: 'voice',
  point: 'page',
  click: 'page',
  fill: 'page',
  press: 'page',
  scroll: 'page',
  open: 'tab',
  wait: 'clock',
  drag: 'page',
  hover: 'page',
  target: 'page',
  type: 'page',
  paste: 'page',
  back: 'tab',
  forward: 'tab',
  newtab: 'tab',
  switchtab: 'tab',
  closetab: 'tab',
  helper: 'tab',
  tell: 'tab',
  stophelper: 'tab',
  handoff: 'stop',
  draw: 'page',
  next: 'stop',
  done: 'stop',
}

const PAGE_CHANGING = new Set<ActKind>([
  'click',
  'fill',
  'press',
  'open',
  'type',
  'paste',
  'back',
  'forward',
  'newtab',
])

const REAL_INPUT = new Set<ActKind>(['click', 'fill', 'press', 'type', 'drag', 'hover'])

const MAX_WAIT_S = 5
const SCROLL_SHARE = 0.8
const MIN_PIXEL_SCROLL = 50
const WEB_PROTOCOLS = new Set(['http:', 'https:'])

export function placeOf(kind: ActKind): StepPlace {
  return PLACES[kind]
}

export function mayChangePage(kind: ActKind): boolean {
  return PAGE_CHANGING.has(kind)
}

export function needsRealInput(kind: ActKind): boolean {
  return REAL_INPUT.has(kind)
}

export function waitMs(step: ActStep): number {
  const seconds = Number(step.value ?? step.text ?? 1)
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  return Math.min(seconds, MAX_WAIT_S) * 1000
}

export function scrollAmount(step: ActStep, viewportHeight: number): number {
  const dy = step.dy ?? 0
  if (Math.abs(dy) >= MIN_PIXEL_SCROLL) return dy
  const page = Math.round(viewportHeight * SCROLL_SHARE)
  const word = `${step.text ?? ''} ${step.value ?? ''}`.toLowerCase()
  return dy < 0 || /\bup\b/.test(word) ? -page : page
}

export function webAddress(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url.includes('://') ? url : `https://${url}`)
    return WEB_PROTOCOLS.has(parsed.protocol) ? parsed.href : null
  } catch {
    return null
  }
}
