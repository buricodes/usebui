import { collapseWhitespace } from '@/browser/dom'

function announceChange(element: HTMLElement) {
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

function setNativeInputValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value)
  announceChange(element)
}

function comparable(text: string): string {
  return collapseWhitespace(text).toLowerCase()
}

export function optionFor(select: HTMLSelectElement, value: string): HTMLOptionElement | undefined {
  const wanted = comparable(value)
  const options = Array.from(select.options).filter((option) => !option.disabled)
  return (
    options.find((option) => comparable(option.text) === wanted) ??
    options.find((option) => comparable(option.value) === wanted) ??
    options.find((option) => comparable(option.text).includes(wanted))
  )
}

function chooseOption(select: HTMLSelectElement, value: string) {
  const option = optionFor(select, value)
  if (!option || option.selected) return
  option.selected = true
  announceChange(select)
}

export function fillElementValue(element: HTMLElement, value: string) {
  if (element instanceof HTMLSelectElement) {
    chooseOption(element, value)
    return
  }
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    setNativeInputValue(element, value)
    return
  }
  if (element.isContentEditable) {
    element.textContent = value
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

export function holdsValue(element: HTMLElement, value: string): boolean {
  if (!(element instanceof HTMLSelectElement)) return readElementValue(element) === value
  const option = optionFor(element, value)
  return !!option && option.selected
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

function mouseAt(x: number, y: number) {
  return { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y }
}

function pointerOf(mouse: ReturnType<typeof mouseAt>) {
  return { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true }
}

export function dispatchHover(element: HTMLElement, x: number, y: number): HTMLElement {
  const target = innermostAt(element, x, y)
  const mouse = mouseAt(x, y)
  const pointer = pointerOf(mouse)
  target.dispatchEvent(new PointerEvent('pointerover', pointer))
  target.dispatchEvent(new PointerEvent('pointerenter', { ...pointer, bubbles: false }))
  target.dispatchEvent(new MouseEvent('mouseover', mouse))
  target.dispatchEvent(new MouseEvent('mouseenter', { ...mouse, bubbles: false }))
  target.dispatchEvent(new PointerEvent('pointermove', pointer))
  target.dispatchEvent(new MouseEvent('mousemove', mouse))
  return target
}

export function keepInThisTab(element: Element): void {
  const link = element.closest('a[href][target]')
  if (!(link instanceof HTMLAnchorElement) || link.target === '_self') return
  if (link.protocol === 'http:' || link.protocol === 'https:') link.target = '_self'
}

export function dispatchPointerClick(element: HTMLElement, x: number, y: number): void {
  const target = dispatchHover(element, x, y)
  const mouse = mouseAt(x, y)
  const pointer = pointerOf(mouse)
  target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, button: 0, buttons: 1 }))
  target.dispatchEvent(new MouseEvent('mousedown', { ...mouse, button: 0, buttons: 1 }))
  element.focus({ preventScroll: true })
  target.dispatchEvent(new PointerEvent('pointerup', { ...pointer, button: 0, buttons: 0 }))
  target.dispatchEvent(new MouseEvent('mouseup', { ...mouse, button: 0, buttons: 0 }))
  keepInThisTab(target)
  target.click()
}
