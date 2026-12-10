import { dispatchHover, dispatchPointerClick } from '@/browser/actions/elementFiller'
import type { Point } from '@/lib/geometry'
import type { KeyCombo } from '@/services/trustedInput/keys'

import { dragPath } from './coords'

const DRAG_STEPS = 8

function mouseAt(point: Point, extra: MouseEventInit = {}): MouseEventInit {
  return {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: point.x,
    clientY: point.y,
    ...extra,
  }
}

export function syntheticClick(element: HTMLElement, point: Point, count: number, right: boolean) {
  if (right) {
    dispatchHover(element, point.x, point.y)
    element.dispatchEvent(new MouseEvent('mousedown', mouseAt(point, { button: 2, buttons: 2 })))
    element.dispatchEvent(new MouseEvent('mouseup', mouseAt(point, { button: 2 })))
    element.dispatchEvent(new MouseEvent('contextmenu', mouseAt(point, { button: 2 })))
    return
  }
  for (let click = 0; click < Math.max(1, count); click++)
    dispatchPointerClick(element, point.x, point.y)
  if (count > 1) element.dispatchEvent(new MouseEvent('dblclick', mouseAt(point, { detail: 2 })))
}

function dragEvent(type: string, point: Point, data: DataTransfer): DragEvent {
  return new DragEvent(type, { ...mouseAt(point), dataTransfer: data })
}

export function syntheticDrag(from: HTMLElement, to: HTMLElement, start: Point, end: Point) {
  from.dispatchEvent(new PointerEvent('pointerdown', { ...mouseAt(start), buttons: 1 }))
  from.dispatchEvent(new MouseEvent('mousedown', mouseAt(start, { buttons: 1 })))
  for (const point of dragPath(start, end, DRAG_STEPS)) {
    const over = document.elementFromPoint(point.x, point.y) ?? to
    over.dispatchEvent(new PointerEvent('pointermove', { ...mouseAt(point), buttons: 1 }))
    over.dispatchEvent(new MouseEvent('mousemove', mouseAt(point, { buttons: 1 })))
  }
  const draggable = from.closest<HTMLElement>('[draggable="true"]')
  if (draggable) {
    const data = new DataTransfer()
    draggable.dispatchEvent(dragEvent('dragstart', start, data))
    for (const type of ['dragenter', 'dragover', 'drop'])
      to.dispatchEvent(dragEvent(type, end, data))
    draggable.dispatchEvent(dragEvent('dragend', end, data))
  }
  to.dispatchEvent(new PointerEvent('pointerup', mouseAt(end)))
  to.dispatchEvent(new MouseEvent('mouseup', mouseAt(end)))
}

export function syntheticCombo(element: HTMLElement, combo: KeyCombo) {
  const flags = {
    altKey: combo.modifiers.includes('Alt'),
    ctrlKey: combo.modifiers.includes('Control'),
    metaKey: combo.modifiers.includes('Meta'),
    shiftKey: combo.modifiers.includes('Shift'),
  }
  const init = {
    key: combo.key.key,
    code: combo.key.code,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...flags,
  }
  element.dispatchEvent(new KeyboardEvent('keydown', init))
  element.dispatchEvent(new KeyboardEvent('keyup', init))
}

export function insertAtCaret(element: HTMLElement, text: string): boolean {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const start = element.selectionStart ?? element.value.length
    const end = element.selectionEnd ?? start
    element.setRangeText(text, start, end, 'end')
    element.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }
  if (!element.isContentEditable) return false
  return document.execCommand('insertText', false, text)
}

export function syntheticWheel(element: Element, point: Point, dy: number) {
  element.dispatchEvent(new WheelEvent('wheel', { ...mouseAt(point), deltaX: 0, deltaY: dy }))
}
