import { clamp } from '@/lib/geometry'
import type { SliderRange } from '@/types/api/models.generated'

export const SLIDER_SELECTOR = 'input[type="range"], [role="slider"]'

const TRACK_WIDTH_RATIO = 4
const MAX_HANDLE_PX = 24
const DEFAULT_MAX = 100

export type TrackPoint = { x: number; y: number }

function numberOr(value: string | null | undefined, fallback: number): number {
  const parsed = Number(value)
  return value !== null && value !== undefined && value !== '' && Number.isFinite(parsed)
    ? parsed
    : fallback
}

export function readSlider(element: HTMLElement): SliderRange | null {
  if (element instanceof HTMLInputElement && element.type === 'range') {
    return {
      min: numberOr(element.min, 0),
      max: numberOr(element.max, DEFAULT_MAX),
      now: numberOr(element.value, 0),
    }
  }
  if (element.getAttribute('role') !== 'slider') return null
  return {
    min: numberOr(element.getAttribute('aria-valuemin'), 0),
    max: numberOr(element.getAttribute('aria-valuemax'), DEFAULT_MAX),
    now: numberOr(element.getAttribute('aria-valuenow'), 0),
    text: element.getAttribute('aria-valuetext') ?? undefined,
  }
}

function trackOf(element: HTMLElement): HTMLElement {
  const own = element.getBoundingClientRect()
  if (own.width > MAX_HANDLE_PX) return element
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.getBoundingClientRect().width >= own.width * TRACK_WIDTH_RATIO) return parent
  }
  return element
}

export function sliderPoint(element: HTMLElement, value: number): TrackPoint | null {
  const range = readSlider(element)
  if (!range || range.max <= range.min) return null
  const share = clamp((value - range.min) / (range.max - range.min), 0, 1)
  const vertical = element.getAttribute('aria-orientation') === 'vertical'
  const track = (vertical ? element : trackOf(element)).getBoundingClientRect()
  return vertical
    ? { x: track.left + track.width / 2, y: track.bottom - share * track.height }
    : { x: track.left + share * track.width, y: track.top + track.height / 2 }
}

export function sliderReads(element: HTMLElement, value: number, toleranceShare: number): boolean {
  const range = readSlider(element)
  if (!range) return false
  return Math.abs(range.now - value) <= (range.max - range.min) * toleranceShare
}
