export type SliderRange = { min: number; max: number; now: number; text?: string }

export const SLIDER_SELECTOR = 'input[type="range"], [role="slider"]'

const DEFAULT_MAX = 100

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
