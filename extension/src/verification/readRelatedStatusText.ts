const NEARBY_STATUS_SELECTOR = '[role="status"], [aria-live]'

function textOf(element: Element | null | undefined): string | undefined {
  return element?.textContent?.trim() || undefined
}

export function readRelatedStatusText(target: HTMLElement): string | undefined {
  const describedBy = target.getAttribute('aria-describedby')
  if (describedBy) {
    const described = describedBy
      .split(/\s+/)
      .map((id) => textOf(document.getElementById(id)))
      .filter(Boolean)
      .join(' ')
    if (described) return described
  }

  const container = target.closest('form, section, li, [role="listitem"]') ?? target.parentElement
  return textOf(container?.querySelector(NEARBY_STATUS_SELECTOR))
}
