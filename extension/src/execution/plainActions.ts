import { resolveActionTarget, resolveTarget } from '@/browser/actions/actionTarget'
import { fillInto } from '@/browser/actions/fieldFill'
import type { FillResult } from '@/browser/actions/fieldFill'
import { pressKey } from '@/browser/actions/keyPress'
import { revealOnHover } from '@/browser/actions/reveal'
import { moveSlider, sliderHolds } from '@/browser/actions/slider'
import { clickUntilToggled } from '@/browser/actions/toggle'
import { isFullyOnScreen } from '@/lib/geometry'
import { readRelatedStatusText } from '@/verification/readRelatedStatusText'
import type { PressKey } from '@/types/api/models.generated'

import type { ActionHandlers } from './stepExecutor'

const NOT_FOUND: FillResult = { found: false, valueConfirmed: false }

async function reach(target: string): Promise<HTMLElement | null> {
  const element = resolveActionTarget(target)
  if (!element) return null
  if (!isFullyOnScreen(element.getBoundingClientRect())) {
    element.scrollIntoView({ behavior: 'instant', block: 'center' })
  }
  return (await revealOnHover(element)) ? element : null
}

async function click(target: string): Promise<boolean> {
  const element = await reach(target)
  if (!element) return false
  await clickUntilToggled(element)
  return true
}

async function fill(target: string, value: string): Promise<FillResult> {
  const element = await reach(target)
  return element ? fillInto(element, value) : NOT_FOUND
}

async function press(target: string, key: PressKey): Promise<boolean> {
  const element = await reach(target)
  if (element) pressKey(element, key)
  return element !== null
}

async function slide(target: string, value: number): Promise<FillResult> {
  const element = await reach(target)
  if (!element) return NOT_FOUND
  const trustedInput = await moveSlider(element, value)
  return { found: true, valueConfirmed: sliderHolds(element, value), trustedInput }
}

export const plainActions: ActionHandlers = {
  onPointToElement: async (target) => (await reach(target)) !== null,
  onScrollToElement: async (target) => (await reach(target)) !== null,
  onClickElement: click,
  onFillElement: fill,
  onPressKey: press,
  onSlide: slide,
}

export async function readStatusNear(target: string): Promise<string | undefined> {
  const element = resolveTarget(target)
  return element ? readRelatedStatusText(element) : undefined
}
