export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function collapseExactDuplicate(text: string): string {
  const words = text.split(' ')
  if (words.length % 2 === 0) {
    const half = words.length / 2
    const firstHalf = words.slice(0, half).join(' ')
    if (firstHalf && firstHalf === words.slice(half).join(' ')) return firstHalf
  }

  const half = text.length / 2
  if (Number.isInteger(half) && half > 0 && text.slice(0, half) === text.slice(half)) {
    return text.slice(0, half)
  }

  return text
}

export function getAccessibleText(element: HTMLElement): string {
  const attributeText =
    element.getAttribute('aria-label') ||
    element.getAttribute('title') ||
    element.getAttribute('placeholder')
  if (attributeText) return attributeText.trim()

  const rendered = collapseWhitespace(element.innerText || element.textContent || '')
  if (rendered) return collapseExactDuplicate(rendered)
  return element.getAttribute('data-tooltip')?.trim() || iconControlName(element)
}

const ICON_NAME_SELECTOR = 'img[alt], svg title, [aria-label]'

function textOfIds(ids: string | null): string {
  if (!ids) return ''
  return ids
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent?.trim())
    .filter(Boolean)
    .join(' ')
}

function linkedTooltipText(element: HTMLElement): string {
  if (!element.id) return ''
  return document.querySelector(`[for="${CSS.escape(element.id)}"]`)?.textContent?.trim() ?? ''
}

function innerIconText(element: HTMLElement): string {
  const icon = element.querySelector(ICON_NAME_SELECTOR)
  if (!icon) return ''
  return (
    icon.getAttribute('alt') ??
    icon.getAttribute('aria-label') ??
    icon.textContent ??
    ''
  ).trim()
}

function iconControlName(element: HTMLElement): string {
  const name =
    textOfIds(element.getAttribute('aria-labelledby')) ||
    linkedTooltipText(element) ||
    textOfIds(element.getAttribute('aria-describedby')) ||
    innerIconText(element)
  return collapseWhitespace(name)
}

export function readFieldText(element: HTMLElement): string {
  if (element instanceof HTMLSelectElement) return element.selectedOptions[0]?.text ?? ''
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
    ? element.value
    : element.innerText
}

export function labelledByText(element: HTMLElement): string | undefined {
  const labelledBy = element.getAttribute('aria-labelledby')
  if (!labelledBy) return undefined
  const text = labelledBy
    .split(/\s+/)
    .map((refId) => document.getElementById(refId)?.innerText?.trim())
    .filter(Boolean)
    .join(' ')
  return text ? collapseWhitespace(text) : undefined
}
