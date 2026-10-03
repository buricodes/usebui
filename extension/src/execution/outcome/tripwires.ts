import {
  collapseWhitespace,
  getAccessibleText,
  isDisabled,
  isNativeCheckable,
  isRenderable,
  isSecretField,
} from '@/browser/dom'
import { refOf } from '@/browser/context/domTree'
import { truncate } from '@/lib/text'

const POPUP_SELECTOR =
  '[role="dialog"], [role="alertdialog"], dialog[open], [role="menu"], [role="listbox"], [aria-modal="true"]'
const LIVE_REGION_SELECTOR = '[role="status"], [role="alert"], [aria-live]:not([aria-live="off"])'
const MAX_LIVE_REGIONS = 5
const MAX_TEXT_CHARS = 160

type ActedElementState = {
  connected: boolean
  name: string
  expanded: string | null
  checked: string | null
  pressed: string | null
  selected: string | null
  disabled: boolean
  value: string | null
}

export type TripwireState = {
  url: string
  title: string
  focusedRef: string | undefined
  openPopups: number
  acted: ActedElementState | null
  liveText: string[]
}

function clip(text: string): string {
  return truncate(collapseWhitespace(text), MAX_TEXT_CHARS)
}

function readChecked(element: HTMLElement): string | null {
  return isNativeCheckable(element) ? String(element.checked) : element.getAttribute('aria-checked')
}

function readValue(element: HTMLElement): string | null {
  if (isSecretField(element)) return null
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return clip(element.value)
  }
  if (element instanceof HTMLSelectElement) return clip(element.value)
  if (element.isContentEditable) return clip(element.innerText)
  return null
}

function readActed(element: HTMLElement | null): ActedElementState | null {
  if (!element) return null
  return {
    connected: element.isConnected,
    name: clip(getAccessibleText(element)),
    expanded: element.getAttribute('aria-expanded'),
    checked: readChecked(element),
    pressed: element.getAttribute('aria-pressed'),
    selected: element.getAttribute('aria-selected'),
    disabled: isDisabled(element),
    value: readValue(element),
  }
}

function readLiveText(): string[] {
  const texts: string[] = []
  for (const region of Array.from(document.querySelectorAll<HTMLElement>(LIVE_REGION_SELECTOR))) {
    if (texts.length >= MAX_LIVE_REGIONS) break
    const text = region.innerText ? clip(region.innerText) : ''
    if (text && isRenderable(region)) texts.push(text)
  }
  return texts
}

export function readTripwires(acted: HTMLElement | null): TripwireState {
  const popups = Array.from(document.querySelectorAll<HTMLElement>(POPUP_SELECTOR))
  return {
    url: window.location.href,
    title: document.title,
    focusedRef: refOf(document.activeElement),
    openPopups: popups.filter((popup) => isRenderable(popup)).length,
    acted: readActed(acted),
    liveText: readLiveText(),
  }
}

const ACTED_PREFIX = 'acted element'

function describeFlip(label: string, before: string | null, after: string | null): string | null {
  if (before === after) return null
  return `${ACTED_PREFIX} ${label}: ${before ?? 'unset'} → ${after ?? 'unset'}`
}

function flippedTo(lines: string[], label: string): string | undefined {
  const prefix = `${ACTED_PREFIX} ${label}: `
  return lines.find((line) => line.startsWith(prefix))?.split(' → ')[1]
}

export function expandedByAction(lines: string[]): boolean {
  return flippedTo(lines, 'expanded') === 'true'
}

export function checkedByAction(lines: string[]): boolean | undefined {
  const flip = flippedTo(lines, 'checked')
  return flip === undefined ? undefined : flip === 'true'
}

export function diffTripwires(before: TripwireState, after: TripwireState): string[] {
  const lines: string[] = []
  if (before.url !== after.url) lines.push(`URL changed to ${after.url}`)
  if (before.title !== after.title) lines.push(`page title changed to "${after.title}"`)
  if (before.focusedRef !== after.focusedRef && after.focusedRef) {
    lines.push(`focus moved to ${after.focusedRef}`)
  }
  if (before.openPopups !== after.openPopups) {
    lines.push(`open dialogs, menus or lists: ${before.openPopups} → ${after.openPopups}`)
  }

  const a = before.acted
  const b = after.acted
  if (a && b) {
    if (a.connected && !b.connected) lines.push('acted element was removed from the page')
    if (b.connected) {
      for (const line of [
        describeFlip('expanded', a.expanded, b.expanded),
        describeFlip('checked', a.checked, b.checked),
        describeFlip('pressed', a.pressed, b.pressed),
        describeFlip('selected', a.selected, b.selected),
        describeFlip('disabled', String(a.disabled), String(b.disabled)),
        describeFlip('value', a.value, b.value),
      ]) {
        if (line) lines.push(line)
      }
      if (a.name !== b.name) lines.push(`acted element now reads "${b.name}"`)
    }
  }

  for (const text of after.liveText) {
    if (!before.liveText.includes(text)) lines.push(`status or alert message: "${text}"`)
  }
  return lines
}
