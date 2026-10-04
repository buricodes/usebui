export type ElementState = {
  selected?: boolean
  current?: boolean
  expanded?: boolean
  checked?: boolean
  pressed?: boolean
  disabled?: boolean
}

export function isNativeCheckable(element: HTMLElement): element is HTMLInputElement {
  return (
    element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')
  )
}

export function isDisabled(element: HTMLElement): boolean {
  const nativeDisabled =
    'disabled' in element && (element as unknown as { disabled: boolean }).disabled
  return nativeDisabled || element.getAttribute('aria-disabled') === 'true'
}

export function getElementState(element: HTMLElement): ElementState {
  const state: ElementState = {}
  if (element.getAttribute('aria-selected') === 'true') state.selected = true

  const current = element.getAttribute('aria-current')
  if (current && current !== 'false') state.current = true

  if (element.getAttribute('aria-expanded') === 'true') state.expanded = true
  if (element.getAttribute('aria-pressed') === 'true') state.pressed = true

  if (
    element.getAttribute('aria-checked') === 'true' ||
    (isNativeCheckable(element) && element.checked)
  ) {
    state.checked = true
  }

  if (isDisabled(element)) state.disabled = true

  return state
}

export function isSwitchedOn(element: HTMLElement): boolean {
  const state = getElementState(element)
  return !!(state.checked || state.pressed)
}
