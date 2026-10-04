import { centreOf } from '@/lib/geometry'
import { wait } from '@/lib/timing'

import { dispatchHover } from './elementFiller'

const REVEAL_WAIT_MS = 400
const MIN_SIZE_PX = 2

function hasSize(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width >= MIN_SIZE_PX && rect.height >= MIN_SIZE_PX
}

function sizedAncestor(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (hasSize(parent)) return parent
  }
  return null
}

export async function revealOnHover(element: HTMLElement): Promise<boolean> {
  if (hasSize(element)) return true
  const area = sizedAncestor(element)
  if (!area) return false
  const centre = centreOf(area.getBoundingClientRect())
  dispatchHover(area, centre.x, centre.y)
  await wait(REVEAL_WAIT_MS)
  return hasSize(element)
}
