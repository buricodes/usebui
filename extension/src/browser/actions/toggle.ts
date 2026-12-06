import { centreOf } from '@/lib/geometry'
import { wait } from '@/lib/timing'

import { dispatchPointerClick } from './elementFiller'

const CHECKABLE = 'input[type="checkbox"], input[type="radio"]'
const TOGGLE_ROLES =
  '[role="checkbox"], [role="switch"], [role="radio"], [role="menuitemcheckbox"], [role="menuitemradio"]'
const RADIO = 'input[type="radio"], [role="radio"], [role="menuitemradio"]'
const NEARBY_LEVELS = 3
const BOX_MAX_PX = 64
const POLL_MS = 50
export const FIRST_CHANGE_WAIT_MS = 400
export const RETRY_CHANGE_WAIT_MS = 250

export function toggleSource(element: HTMLElement): HTMLElement | null {
  if (element.matches(`${CHECKABLE}, ${TOGGLE_ROLES}, [aria-pressed]`)) return element
  if (element instanceof HTMLLabelElement && element.control?.matches(CHECKABLE)) {
    return element.control as HTMLElement
  }
  const inner = element.querySelectorAll<HTMLElement>(`${CHECKABLE}, ${TOGGLE_ROLES}`)
  if (inner.length === 1 && isSmallBox(element)) return inner[0] ?? null
  return element.closest<HTMLElement>(TOGGLE_ROLES)
}

function isSmallBox(element: HTMLElement): boolean {
  const { width, height } = element.getBoundingClientRect()
  return width <= BOX_MAX_PX && height <= BOX_MAX_PX
}

export function toggleState(element: HTMLElement): string {
  if (element instanceof HTMLInputElement) return String(element.checked)
  return element.getAttribute('aria-checked') ?? element.getAttribute('aria-pressed') ?? ''
}

function nearbyArea(source: HTMLElement): HTMLElement | null {
  let area: HTMLElement | null = source
  for (let level = 0; level < NEARBY_LEVELS && area?.parentElement; level++) {
    area = area.parentElement
  }
  return area
}

function clickAtCentre(element: HTMLElement) {
  const point = centreOf(element.getBoundingClientRect())
  dispatchPointerClick(element, point.x, point.y)
}

function clickWhatIsOnTop(clicked: HTMLElement, source: HTMLElement): boolean {
  const point = centreOf(clicked.getBoundingClientRect())
  const hit = document.elementFromPoint(point.x, point.y)
  if (!(hit instanceof HTMLElement) || hit === clicked || clicked.contains(hit)) return false
  if (!nearbyArea(source)?.contains(hit)) return false
  clickAtCentre(hit)
  return true
}

function clickDirectly(clicked: HTMLElement, source: HTMLElement): boolean {
  if (source === clicked) return false
  source.click()
  return true
}

function clickLabel(clicked: HTMLElement, source: HTMLElement): boolean {
  const label = source instanceof HTMLInputElement ? source.labels?.[0] : undefined
  if (!label || label === clicked || label.contains(clicked)) return false
  label.click()
  return true
}

function pressSpace(_clicked: HTMLElement, source: HTMLElement): boolean {
  source.focus({ preventScroll: true })
  const key = { key: ' ', code: 'Space', bubbles: true, cancelable: true, composed: true }
  source.dispatchEvent(new KeyboardEvent('keydown', key))
  source.dispatchEvent(new KeyboardEvent('keyup', key))
  return true
}

const RETRIES = [clickWhatIsOnTop, clickDirectly, clickLabel, pressSpace]

async function changedFrom(
  source: HTMLElement,
  before: string,
  within: number,
  url: string,
): Promise<boolean> {
  for (let waited = 0; waited < within; waited += POLL_MS) {
    await wait(POLL_MS)
    if (!source.isConnected || location.href !== url) return true
    if (toggleState(source) !== before) return true
  }
  return false
}

export async function clickUntilToggled(
  clicked: HTMLElement,
  click: () => void | Promise<void> = () => clickAtCentre(clicked),
): Promise<boolean> {
  const source = toggleSource(clicked)
  if (!source) {
    await click()
    return true
  }
  const before = toggleState(source)
  const url = location.href
  await click()
  if (
    (source.matches(RADIO) && before === 'true') ||
    (await changedFrom(source, before, FIRST_CHANGE_WAIT_MS, url))
  ) {
    return true
  }
  for (const retry of RETRIES) {
    if (retry(clicked, source) && (await changedFrom(source, before, RETRY_CHANGE_WAIT_MS, url))) {
      return true
    }
  }
  return false
}
