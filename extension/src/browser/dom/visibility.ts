import { isNativeCheckable } from './elementState'

export function isRenderable(
  element: HTMLElement,
  style: CSSStyleDeclaration = getComputedStyle(element),
): boolean {
  if (style.visibility === 'hidden' || style.display === 'none') return false
  if (style.display === 'contents') return true
  return !(element.offsetParent === null && style.position !== 'fixed')
}

export function isNativeRange(element: HTMLElement): boolean {
  return element instanceof HTMLInputElement && element.type === 'range'
}

export function isVisible(
  element: HTMLElement,
  style: CSSStyleDeclaration = getComputedStyle(element),
): boolean {
  if (!isRenderable(element, style)) return false

  if (isNativeCheckable(element) || isNativeRange(element)) return true

  if (Number(style.opacity) === 0) return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

export function isCollapsed(
  element: HTMLElement,
  style: CSSStyleDeclaration = getComputedStyle(element),
): boolean {
  if (!isRenderable(element, style) || Number(style.opacity) === 0) return false
  const rect = element.getBoundingClientRect()
  return (rect.width === 0) !== (rect.height === 0)
}
