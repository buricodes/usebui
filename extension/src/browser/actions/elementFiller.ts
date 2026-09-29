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

export function dispatchPointerClick(element: HTMLElement, x: number, y: number): void {
  const mouse = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    clientX: x,
    clientY: y,
  }
  const pointer = { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true }
  element.dispatchEvent(new PointerEvent('pointerover', pointer))
  element.dispatchEvent(new MouseEvent('mouseover', mouse))
  element.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, button: 0, buttons: 1 }))
  element.dispatchEvent(new MouseEvent('mousedown', { ...mouse, button: 0, buttons: 1 }))
  element.focus({ preventScroll: true })
  element.dispatchEvent(new PointerEvent('pointerup', { ...pointer, button: 0, buttons: 0 }))
  element.dispatchEvent(new MouseEvent('mouseup', { ...mouse, button: 0, buttons: 0 }))
  element.click()
}
