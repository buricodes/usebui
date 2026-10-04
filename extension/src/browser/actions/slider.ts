import { readSlider, sliderPoint, sliderReads } from '@/browser/dom/slider'
import type { TrustedInputResult } from '@/services/trustedInput/protocol'
import { sendTrustedInput } from '@/services/trustedInput/trustedInputClient'

import { dispatchPointerClick, fillElementValue } from './elementFiller'

const SLIDER_TOLERANCE_SHARE = 0.02

async function dragBetween(
  element: HTMLElement,
  fromValue: number,
  toValue: number,
): Promise<TrustedInputResult> {
  const from = sliderPoint(element, fromValue)
  const to = sliderPoint(element, toValue)
  if (!from || !to) return 'failed'
  const sent = await sendTrustedInput([{ kind: 'drag', from, to }])
  if (sent !== 'done') dispatchPointerClick(element, to.x, to.y)
  return sent
}

async function dragTo(element: HTMLElement, value: number): Promise<TrustedInputResult> {
  const first = await dragBetween(element, readSlider(element)?.now ?? value, value)
  const landed = readSlider(element)?.now
  if (landed === undefined || landed === value) return first
  return dragBetween(element, landed, value + (value - landed))
}

export async function moveSlider(
  element: HTMLElement,
  value: number,
): Promise<TrustedInputResult | undefined> {
  if (!(element instanceof HTMLInputElement)) return dragTo(element, value)
  fillElementValue(element, String(value))
  return undefined
}

export function sliderHolds(element: HTMLElement, value: number): boolean {
  return sliderReads(element, value, SLIDER_TOLERANCE_SHARE)
}
