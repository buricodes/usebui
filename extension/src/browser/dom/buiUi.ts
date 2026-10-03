import { BUI_UI_ATTRIBUTE, DOCK_HOST_ID, PAGE_MAP_OVERLAY_ID } from '@/const/dom'

const BUI_UI_SELECTOR = `[${BUI_UI_ATTRIBUTE}], #${DOCK_HOST_ID}, #${PAGE_MAP_OVERLAY_ID}`

export function markAsBuiUi(host: HTMLElement): void {
  host.setAttribute(BUI_UI_ATTRIBUTE, '')
}

export function isBuiElement(element: Element): boolean {
  return element.closest(BUI_UI_SELECTOR) !== null
}
