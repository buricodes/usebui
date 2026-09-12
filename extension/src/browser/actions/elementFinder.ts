import { readElementValue } from './elementFiller'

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

// True if this element isn't hidden via display/visibility/an ancestor chain - deliberately
// excludes the opacity and rect-size checks, since a zero-size container (a portal-root div,
// commonly) can legitimately wrap a position:fixed/absolute descendant that escapes its box
// and renders elsewhere - so a subtree walk shouldn't stop here, only a leaf-visibility check should.
export function isRenderable(element: HTMLElement): boolean {
  const style = getComputedStyle(element)
  if (style.visibility === 'hidden' || style.display === 'none') return false
  return !(element.offsetParent === null && style.position !== 'fixed')
}

export function isVisible(element: HTMLElement): boolean {
  if (!isRenderable(element)) return false
  const style = getComputedStyle(element)

  // Custom-styled checkboxes/radios routinely hide the native input (opacity:0, 0x0 box)
  // and render the actual checkmark/label via a sibling element instead - the opacity/size
  // checks below would wrongly flag these as invisible, so skip them for this element type.
  const isCheckable =
    element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')
  if (isCheckable) return true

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
  return collapseExactDuplicate(rendered)
}

export function getElementState(element: HTMLElement): {
  selected?: boolean
  current?: boolean
  expanded?: boolean
  checked?: boolean
  disabled?: boolean
} {
  const state: {
    selected?: boolean
    current?: boolean
    expanded?: boolean
    checked?: boolean
    disabled?: boolean
  } = {}
  if (element.getAttribute('aria-selected') === 'true') state.selected = true

  const current = element.getAttribute('aria-current')
  if (current && current !== 'false') state.current = true

  if (element.getAttribute('aria-expanded') === 'true') state.expanded = true

  const isNativeCheckable =
    element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio')
  if (element.getAttribute('aria-checked') === 'true' || (isNativeCheckable && element.checked)) {
    state.checked = true
  }

  // 'disabled' exists on button/input/textarea/select/optgroup/option/fieldset - checked generically
  // rather than an instanceof chain over all of them. Custom-styled controls (no native disabled
  // property) commonly use aria-disabled instead, so both are checked.
  const nativeDisabled = 'disabled' in element && (element as unknown as { disabled: boolean }).disabled
  if (nativeDisabled || element.getAttribute('aria-disabled') === 'true') state.disabled = true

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

export function findByText(query: string): ElementMatch | null {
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
  if (wrappingLabel?.innerText?.trim()) return collapseWhitespace(wrappingLabel.innerText)

  // Some custom checkbox/radio rows wrap only the input's visual box in a bare <label>,
  // with the actual visible text as a sibling element in the shared row container instead -
  // fall back to that row's text in that case.
  if (wrappingLabel?.parentElement?.innerText?.trim()) {
    return collapseWhitespace(wrappingLabel.parentElement.innerText)
  }

  return element.getAttribute('placeholder') || element.getAttribute('name') || ''
}

export function findFillableField(query: string): ElementMatch | null {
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

function isEmptyField(element: HTMLElement): boolean {
  return readElementValue(element).trim() === ''
}

export function findEmptyFillableFields(): HTMLElement[] {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(FILLABLE_SELECTOR))
  return candidates
    .filter((element) => isVisible(element) && isEmptyField(element))
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
}
