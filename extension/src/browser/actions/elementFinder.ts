export type ElementMatch = {
  element: HTMLElement
  rect: DOMRect
  score: number
}

const LANDMARK_SELECTORS: Record<string, string> = {
  footer: 'footer',
  header: 'header',
  nav: 'nav',
  navigation: 'nav',
}

const CANDIDATE_SELECTOR = [
  'button',
  'a',
  'input[type="submit"]',
  'input[type="button"]',
  '[role="button"]',
  '[role="link"]',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'label',
  'summary',
].join(', ')

const TAG_SCORE_BONUS: Record<string, number> = {
  button: 20,
  a: 18,
  input: 16,
  label: 8,
  summary: 8,
}

export const FILLABLE_SELECTOR = [
  'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="range"]):not([type="file"]):not([type="color"])',
  'textarea',
  '[contenteditable="true"]',
].join(', ')

const FILLER_PREFIXES = ['the ', 'a ', 'an ']
const FILLER_SUFFIXES = [' button', ' link', ' tab', ' icon', ' option', ' menu', ' is']

function normalizeQuery(query: string): string {
  let normalized = query.toLowerCase().trim()
  for (const prefix of FILLER_PREFIXES) {
    if (normalized.startsWith(prefix)) normalized = normalized.slice(prefix.length)
  }
  for (const suffix of FILLER_SUFFIXES) {
    if (normalized.endsWith(suffix)) normalized = normalized.slice(0, -suffix.length)
  }
  return normalized.trim()
}

export function isRenderable(
  element: HTMLElement,
  style: CSSStyleDeclaration = getComputedStyle(element),
): boolean {
  if (style.visibility === 'hidden' || style.display === 'none') return false
  if (style.display === 'contents') return true
  return !(element.offsetParent === null && style.position !== 'fixed')
}

export function isVisible(
  element: HTMLElement,
  style: CSSStyleDeclaration = getComputedStyle(element),
): boolean {
  if (!isRenderable(element, style)) return false

  if (isNativeCheckable(element)) return true

  if (Number(style.opacity) === 0) return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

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
  return element.getAttribute('data-tooltip')?.trim() ?? ''
}

export function readFieldText(element: HTMLElement): string {
  if (element instanceof HTMLSelectElement) return element.selectedOptions[0]?.text ?? ''
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
    ? element.value
    : element.innerText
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

export function getElementState(element: HTMLElement): {
  selected?: boolean
  current?: boolean
  expanded?: boolean
  checked?: boolean
  pressed?: boolean
  disabled?: boolean
} {
  const state: {
    selected?: boolean
    current?: boolean
    expanded?: boolean
    checked?: boolean
    pressed?: boolean
    disabled?: boolean
  } = {}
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

function scoreMatch(candidateText: string, query: string, tagName: string): number {
  const candidate = candidateText.toLowerCase().trim()
  if (!candidate || !query) return 0

  let textScore = 0
  if (candidate === query) textScore = 100
  else if (candidate.startsWith(query) || query.startsWith(candidate)) textScore = 80
  else if (candidate.includes(query) || query.includes(candidate)) textScore = 60
  if (textScore === 0) return 0

  if (candidate.length > query.length * 6 + 20) textScore -= 20

  return textScore + (TAG_SCORE_BONUS[tagName] ?? 0)
}

function findByText(query: string): ElementMatch | null {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return null

  const candidates = Array.from(document.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR))
  let best: ElementMatch | null = null

  for (const element of candidates) {
    const text = getAccessibleText(element)
    const score = scoreMatch(text, normalizedQuery, element.tagName.toLowerCase())
    if (score <= 0) continue
    if (!isVisible(element)) continue
    if (!best || score > best.score) {
      best = { element, rect: element.getBoundingClientRect(), score }
    }
  }

  return best
}

function findLandmark(query: string): HTMLElement | null {
  const selector = LANDMARK_SELECTORS[query.trim().toLowerCase()]
  return selector ? document.querySelector<HTMLElement>(selector) : null
}

export function resolveElementByText(query: string): HTMLElement | null {
  return findLandmark(query) ?? findByText(query)?.element ?? null
}

export function fieldLabelHints(element: HTMLElement): string[] {
  const hints = new Set([
    getFieldLabel(element),
    element.getAttribute('aria-label') ?? '',
    element.getAttribute('placeholder') ?? '',
    element.getAttribute('name') ?? '',
    element.matches(FILLABLE_SELECTOR) ? precedingLabelText(element) : '',
  ])
  hints.delete('')
  return Array.from(hints)
}

const TEXT_HOLDING_FIELDS = 'select, textarea'

function labelTextOf(label: HTMLElement): string {
  if (!label.querySelector(TEXT_HOLDING_FIELDS)) return collapseWhitespace(label.innerText ?? '')
  const copy = label.cloneNode(true) as HTMLElement
  copy.querySelectorAll(TEXT_HOLDING_FIELDS).forEach((field) => field.remove())
  return collapseWhitespace(copy.textContent ?? '')
}

export function getFieldLabel(element: HTMLElement): string {
  const ariaLabel = element.getAttribute('aria-label')
  if (ariaLabel) return ariaLabel.trim()

  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((refId) => document.getElementById(refId)?.innerText?.trim())
      .filter(Boolean)
      .join(' ')
    if (text) return collapseWhitespace(text)
  }

  const id = element.getAttribute('id')
  if (id) {
    const associatedLabel = document.querySelector<HTMLElement>(`label[for="${CSS.escape(id)}"]`)
    if (associatedLabel?.innerText?.trim()) return collapseWhitespace(associatedLabel.innerText)
  }

  const wrappingLabel = element.closest<HTMLElement>('label')
  const wrappingText = wrappingLabel && labelTextOf(wrappingLabel)
  if (wrappingText) return wrappingText

  if (wrappingLabel?.parentElement?.innerText?.trim()) {
    return collapseWhitespace(wrappingLabel.parentElement.innerText)
  }

  return (
    element.getAttribute('placeholder') ||
    (element.matches(FILLABLE_SELECTOR) ? precedingLabelText(element) : '') ||
    element.getAttribute('name') ||
    ''
  )
}

const MAX_NEARBY_LABEL_CHARS = 60
const MAX_NEARBY_LABEL_DEPTH = 8

function holdsSeveralVisibleFields(container: HTMLElement): boolean {
  let count = 0
  for (const field of container.querySelectorAll<HTMLElement>(FILLABLE_SELECTOR)) {
    if (isVisible(field) && ++count > 1) return true
  }
  return false
}

function precedingLabelText(element: HTMLElement): string {
  let node: HTMLElement = element
  for (let depth = 0; depth < MAX_NEARBY_LABEL_DEPTH; depth++) {
    const sibling = node.previousElementSibling
    if (sibling instanceof HTMLElement && !sibling.querySelector(FILLABLE_SELECTOR)) {
      const text = collapseWhitespace(sibling.innerText ?? '')
      if (text && text.length <= MAX_NEARBY_LABEL_CHARS) return text
    }
    const parent = node.parentElement
    if (!parent || holdsSeveralVisibleFields(parent)) break
    node = parent
  }
  return ''
}

function findFillableField(query: string): ElementMatch | null {
  const normalizedQuery = normalizeQuery(query)
  if (!normalizedQuery) return null

  const candidates = Array.from(document.querySelectorAll<HTMLElement>(FILLABLE_SELECTOR))
  let best: ElementMatch | null = null

  for (const element of candidates) {
    const label = getFieldLabel(element)
    const score = scoreMatch(label, normalizedQuery, element.tagName.toLowerCase())
    if (score <= 0) continue
    if (!isVisible(element)) continue
    if (!best || score > best.score) {
      best = { element, rect: element.getBoundingClientRect(), score }
    }
  }

  return best
}

export function resolveFillableField(query: string): HTMLElement | null {
  return findFillableField(query)?.element ?? null
}

const SECRET_AUTOCOMPLETE = /\b(current-password|new-password|one-time-code|cc-[a-z-]+)\b/i
const SECRET_LABEL = /\b(password|passcode|card number|cvv|cvc|security code|expiry|iban)\b/i

export function isSecretField(
  element: HTMLElement,
  label: string = getFieldLabel(element),
): boolean {
  if (element instanceof HTMLInputElement && element.type === 'password') return true
  if (SECRET_AUTOCOMPLETE.test(element.getAttribute('autocomplete') ?? '')) return true
  return SECRET_LABEL.test(label || element.getAttribute('placeholder') || '')
}
