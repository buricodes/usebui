import { BUI_UI_ATTRIBUTE, BUI_HOST_ID, PAGE_MAP_OVERLAY_ID } from '@/const/dom'

export const BUI_UI_SELECTOR = `[${BUI_UI_ATTRIBUTE}], #${BUI_HOST_ID}, #${PAGE_MAP_OVERLAY_ID}`

export function markAsBuiUi(host: HTMLElement): void {
  host.setAttribute(BUI_UI_ATTRIBUTE, '')
}

export function isBuiElement(element: Element): boolean {
  return element.closest(BUI_UI_SELECTOR) !== null
}

let shadowRoot: ShadowRoot | null = null

export function attachBuiRoot(host: HTMLElement): ShadowRoot {
  shadowRoot = host.attachShadow({ mode: 'closed' })
  return shadowRoot
}

export function buiRoot(): ShadowRoot | null {
  return shadowRoot
}
