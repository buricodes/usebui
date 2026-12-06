import { isNativeRange } from '@/browser/dom'
import { centreOf } from '@/lib/geometry'
import { wait } from '@/lib/timing'

import { dispatchHover } from './elementFiller'

const REVEAL_WAIT_MS = 400
const MIN_SIZE_PX = 2

function hasSize(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width >= MIN_SIZE_PX && rect.height >= MIN_SIZE_PX
}

const CHECKABLE_INPUT = 'input[type="checkbox"], input[type="radio"]'

export function visibleStandIn(element: HTMLElement): HTMLElement {
  if (hasSize(element) || !(element instanceof HTMLInputElement)) return element
  if (!element.matches(CHECKABLE_INPUT)) return element
  const labels = [...Array.from(element.labels ?? []), element.closest('label')]
  return labels.find((label): label is HTMLLabelElement => !!label && hasSize(label)) ?? element
}

function sizedAncestor(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (hasSize(parent)) return parent
  }
  return null
}

export async function revealOnHover(element: HTMLElement): Promise<boolean> {
  if (hasSize(element) || isNativeRange(element)) return true
  const area = sizedAncestor(element)
  if (!area) return false
  const centre = centreOf(area.getBoundingClientRect())
  dispatchHover(area, centre.x, centre.y)
  await wait(REVEAL_WAIT_MS)
  return hasSize(element)
}
