import {
  collapseWhitespace,
  FILLABLE_SELECTOR,
  isSecretField,
  readFieldText,
} from '@/browser/actions/elementFinder'
import { collectPrimaryContent } from '@/browser/context/collectors/primaryContentCollector'
import {
  buildContextSnapshot,
  elementAtPoint,
  FIELD_ROLES,
  flattenTree,
  isUnnamed,
  ownText,
  TEXT_ROLE,
} from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import type { ContextNode } from '@/types/browserContext'

const SAMPLE_STEP_PX = 16
const MAX_TEXT_SAMPLE_CHARS = 60
const MIN_TEXT_SAMPLE_CHARS = 3
const MAX_REPORTED = 40
const MIN_HIT_PX = 2
const CLICKABLE_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  'summary',
  '[contenteditable="true"]',
  '[onclick]',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="combobox"]',
  '[role="textbox"]',
  '[role="treeitem"]',
  '[role="gridcell"]',
].join(', ')
const ROW_PART_ROLES = new Set(['gridcell', 'cell', 'row', 'columnheader', 'rowheader'])
const CONTAINER_ROLES = new Set([
  'tablist',
  'toolbar',
  'menu',
  'menubar',
  'listbox',
  'list',
  'grid',
  'tree',
  'navigation',
  'group',
  'presentation',
])
const MIN_CONTROL_PX = 8
const SAME_TARGET_AREA = 0.6
const SAME_TEXT_HOPS = 3
const ICON_MAX_PX = 48
const MAX_CONTROL_TEXT = 40
const MAX_ICON_TEXT = 3

export type AuditElement = {
  tag: string
  role?: string
  text: string
  hint?: string
  rect: { x: number; y: number; width: number; height: number }
}

export type PageAudit = {
  url: string
  title: string
  viewport: { width: number; height: number; scrollY: number }
  counts: { sent: number; trimmed: number }
  scores: {
    clickableCoverage: number
    reachable: number
    fieldsNamed: number
    fieldValuesShown: number
    textCoverage: number
  }
  missingClickables: AuditElement[]
  coveredRefs: { ref: string; label: string; coveredBy: AuditElement }[]
  unnamedFields: { ref: string; label: string }[]
  hiddenValues: { ref: string; label: string }[]
  missingText: string[]
}

export type DetailedAudit = {
  audit: PageAudit
  missingElements: HTMLElement[]
  coveredElements: HTMLElement[]
}

type RefEntry = { node: ContextNode; element: HTMLElement }

type Sampling = {
  covered: Set<HTMLElement>
  missing: Map<HTMLElement, AuditElement>
  textSamples: Map<HTMLElement, string>
}

function describe(element: HTMLElement): AuditElement {
  const rect = element.getBoundingClientRect()
  const hint =
    element.getAttribute('aria-label') ||
    element.getAttribute('title') ||
    element.getAttribute('data-tooltip') ||
    element.getAttribute('alt') ||
    undefined
  return {
    tag: element.tagName.toLowerCase(),
    role: element.getAttribute('role') ?? undefined,
    text: collapseWhitespace(element.innerText ?? '').slice(0, MAX_TEXT_SAMPLE_CHARS),
    hint: hint?.slice(0, MAX_TEXT_SAMPLE_CHARS),
    rect: {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
  }
}

function area(rect: DOMRect): number {
  return rect.width * rect.height
}

function looksClickable(element: HTMLElement): boolean {
  if (element.matches(CLICKABLE_SELECTOR)) return true
  const tabIndex = element.getAttribute('tabindex')
  if (tabIndex !== null && Number(tabIndex) >= 0) return true
  if (getComputedStyle(element).cursor !== 'pointer') return false
  const parent = element.parentElement
  return !parent || getComputedStyle(parent).cursor !== 'pointer'
}

function isNestedControl(element: HTMLElement, mapped: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  if (rect.width < MIN_CONTROL_PX || rect.height < MIN_CONTROL_PX) return false
  const mappedArea = area(mapped.getBoundingClientRect())
  if (mappedArea > 0 && area(rect) >= mappedArea * SAME_TARGET_AREA) return false
  const tag = element.tagName.toLowerCase()
  const role = element.getAttribute('role') ?? ''
  if (tag === 'td' || tag === 'th' || ROW_PART_ROLES.has(role)) return false
  const text = collapseWhitespace(element.innerText ?? '')
  if (element.matches(CLICKABLE_SELECTOR)) return text.length <= MAX_CONTROL_TEXT
  const iconSized = rect.width <= ICON_MAX_PX && rect.height <= ICON_MAX_PX
  const hinted =
    element.hasAttribute('data-tooltip') || (tag !== 'img' && element.hasAttribute('aria-label'))
  return (
    hinted &&
    iconSized &&
    text.length <= MAX_ICON_TEXT &&
    getComputedStyle(element).cursor === 'pointer'
  )
}

function refEntries(snapshot: ContextSnapshot): RefEntry[] {
  return flattenTree(snapshot.tree).flatMap((node) => {
    const element = snapshot.elements.get(node)
    return node.ref && element ? [{ node, element }] : []
  })
}

function labelOf(node: ContextNode): string {
  return node.name ? `${node.role} "${node.name}"` : node.role
}

function ratio(part: number, whole: number): number {
  return whole === 0 ? 1 : Math.round((part / whole) * 100) / 100
}

function mappedSurface(element: HTMLElement, sentRefs: RefEntry[]): HTMLElement | null {
  if (element instanceof HTMLLabelElement) {
    const control = element.control
    if (control instanceof HTMLElement && sentRefs.some((entry) => entry.element === control)) {
      return control
    }
    for (const entry of sentRefs) if (element.contains(entry.element)) return entry.element
  }
  const text = collapseWhitespace(element.innerText ?? '').toLowerCase()
  if (!text) return null
  let scope: HTMLElement | null = element.parentElement
  for (let hop = 0; scope && hop < SAME_TEXT_HOPS; hop++, scope = scope.parentElement) {
    for (const entry of sentRefs) {
      if (scope.contains(entry.element) && (entry.node.name ?? '').toLowerCase().includes(text)) {
        return entry.element
      }
    }
  }
  return null
}

function samplePoint(
  x: number,
  y: number,
  sentRefs: RefEntry[],
  mapped: Set<HTMLElement>,
  sampling: Sampling,
) {
  const top = elementAtPoint(x, y)
  if (!top) return
  const text = ownText(top)
  if (text.length >= MIN_TEXT_SAMPLE_CHARS && !sampling.textSamples.has(top)) {
    sampling.textSamples.set(top, text.slice(0, MAX_TEXT_SAMPLE_CHARS))
  }
  let clickable: HTMLElement | null = null
  let owner: HTMLElement | null = null
  const chain: HTMLElement[] = []
  for (
    let node: HTMLElement | null = top;
    node && node !== document.body;
    node = node.parentElement
  ) {
    if (mapped.has(node)) {
      owner = node
      break
    }
    if (!clickable && looksClickable(node)) clickable = node
    chain.push(node)
  }
  const inside = owner
  const nested = inside ? (chain.find((node) => isNestedControl(node, inside)) ?? null) : null
  const standalone =
    clickable && !CONTAINER_ROLES.has(clickable.getAttribute('role') ?? '') ? clickable : null
  if (!owner && standalone) owner = mappedSurface(standalone, sentRefs)
  const gap = owner ? nested : standalone
  if (gap && !sampling.missing.has(gap)) sampling.missing.set(gap, describe(gap))
  else if (owner && !gap) sampling.covered.add(owner)
}

function sampleViewport(sentRefs: RefEntry[]): Sampling {
  const mapped = new Set(sentRefs.map((entry) => entry.element))
  const sampling: Sampling = { covered: new Set(), missing: new Map(), textSamples: new Map() }
  for (let y = SAMPLE_STEP_PX / 2; y < window.innerHeight; y += SAMPLE_STEP_PX) {
    for (let x = SAMPLE_STEP_PX / 2; x < window.innerWidth; x += SAMPLE_STEP_PX) {
      samplePoint(x, y, sentRefs, mapped, sampling)
    }
  }
  return sampling
}

function findCoveredRefs(sentRefs: RefEntry[]) {
  const coveredRefs: PageAudit['coveredRefs'] = []
  const behind: HTMLElement[] = []
  let inViewport = 0
  for (const { node, element } of sentRefs) {
    const rect = element.getBoundingClientRect()
    if (rect.width < MIN_HIT_PX || rect.height < MIN_HIT_PX) continue
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) continue
    inViewport++
    const top = elementAtPoint(cx, cy)
    if (!top || element.contains(top) || top.contains(element)) continue
    const label = element instanceof HTMLInputElement ? element.labels?.[0] : null
    if (label && label.contains(top)) continue
    coveredRefs.push({ ref: node.ref ?? '', label: labelOf(node), coveredBy: describe(top) })
    behind.push(element)
  }
  return { coveredRefs, behind, inViewport }
}

function auditFields(sentRefs: RefEntry[]) {
  const fields = sentRefs.filter(
    ({ node, element }) => FIELD_ROLES.has(node.role) || element.matches(FILLABLE_SELECTOR),
  )
  const unnamedFields = fields
    .filter(({ node }) => isUnnamed(node))
    .map(({ node }) => ({ ref: node.ref ?? '', label: labelOf(node) }))
  const withLiveValue = fields.filter(
    ({ element }) => !isSecretField(element) && collapseWhitespace(readFieldText(element)) !== '',
  )
  const hiddenValues = withLiveValue
    .filter(({ node }) => !node.value)
    .map(({ node }) => ({ ref: node.ref ?? '', label: labelOf(node) }))
  return { fields, unnamedFields, withLiveValue, hiddenValues }
}

function auditText(full: ContextSnapshot, allRefs: RefEntry[], samples: Map<HTMLElement, string>) {
  const primary = (collectPrimaryContent() ?? '').toLowerCase()
  const texts = flattenTree(full.tree).flatMap((node) =>
    node.role === TEXT_ROLE && node.name ? [node.name] : [],
  )
  const names = [
    ...allRefs.map(
      ({ node }) => `${node.name ?? ''} ${node.value ?? ''} ${node.placeholder ?? ''}`,
    ),
    ...texts,
  ]
    .join(' ')
    .toLowerCase()
  const missingText: string[] = []
  let found = 0
  for (const text of samples.values()) {
    const needle = text.toLowerCase()
    if (primary.includes(needle) || names.includes(needle)) found++
    else missingText.push(text)
  }
  return { missingText, found }
}

export function runDetailedPageAudit(
  sent: ContextSnapshot = buildContextSnapshot(),
  full: ContextSnapshot = buildContextSnapshot({ capLeaves: false }),
): DetailedAudit {
  const sentRefs = refEntries(sent)
  const allRefs = refEntries(full)
  const sampling = sampleViewport(sentRefs)
  const covered = findCoveredRefs(sentRefs)
  const fields = auditFields(sentRefs)
  const text = auditText(full, allRefs, sampling.textSamples)

  const audit: PageAudit = {
    url: location.href,
    title: document.title,
    viewport: { width: window.innerWidth, height: window.innerHeight, scrollY: window.scrollY },
    counts: { sent: sentRefs.length, trimmed: allRefs.length - sentRefs.length },
    scores: {
      clickableCoverage: ratio(
        sampling.covered.size,
        sampling.covered.size + sampling.missing.size,
      ),
      reachable: ratio(covered.inViewport - covered.coveredRefs.length, covered.inViewport),
      fieldsNamed: ratio(fields.fields.length - fields.unnamedFields.length, fields.fields.length),
      fieldValuesShown: ratio(
        fields.withLiveValue.length - fields.hiddenValues.length,
        fields.withLiveValue.length,
      ),
      textCoverage: ratio(text.found, sampling.textSamples.size),
    },
    missingClickables: Array.from(sampling.missing.values()).slice(0, MAX_REPORTED),
    coveredRefs: covered.coveredRefs.slice(0, MAX_REPORTED),
    unnamedFields: fields.unnamedFields,
    hiddenValues: fields.hiddenValues,
    missingText: text.missingText.slice(0, MAX_REPORTED),
  }
  return {
    audit,
    missingElements: Array.from(sampling.missing.keys()),
    coveredElements: covered.behind,
  }
}
