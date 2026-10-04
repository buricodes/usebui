function setNativeInputValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

export function fillElementValue(element: HTMLElement, value: string) {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    setNativeInputValue(element, value)
    return
  }
  if (element.isContentEditable) {
    element.textContent = value
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

export function readElementValue(element: HTMLElement): string {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element.value
  }
  if (element.isContentEditable) {
    return element.textContent ?? ''
  }
  return ''
}

function innermostAt(element: HTMLElement, x: number, y: number): HTMLElement {
  const hit = document.elementFromPoint(x, y)
  return hit instanceof HTMLElement && element.contains(hit) ? hit : element
}

export function dispatchPointerClick(element: HTMLElement, x: number, y: number): void {
  const target = innermostAt(element, x, y)
  const mouse = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: x,
    clientY: y,
  }
  const pointer = { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true }
  target.dispatchEvent(new PointerEvent('pointerover', pointer))
  target.dispatchEvent(new PointerEvent('pointerenter', { ...pointer, bubbles: false }))
  target.dispatchEvent(new MouseEvent('mouseover', mouse))
  target.dispatchEvent(new MouseEvent('mouseenter', { ...mouse, bubbles: false }))
  target.dispatchEvent(new PointerEvent('pointermove', pointer))
  target.dispatchEvent(new MouseEvent('mousemove', mouse))
  target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, button: 0, buttons: 1 }))
  target.dispatchEvent(new MouseEvent('mousedown', { ...mouse, button: 0, buttons: 1 }))
  element.focus({ preventScroll: true })
  target.dispatchEvent(new PointerEvent('pointerup', { ...pointer, button: 0, buttons: 0 }))
  target.dispatchEvent(new MouseEvent('mouseup', { ...mouse, button: 0, buttons: 0 }))
  target.click()
}
