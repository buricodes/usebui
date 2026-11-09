import {
  collapseWhitespace,
  FILLABLE_SELECTOR,
  getAccessibleText,
  getElementState,
  fieldLabelHints,
  fieldCaption,
  getFieldLabel,
  isSecretField,
  isVisible,
  readFieldText,
  DIALOG_SELECTOR,
  HEADING_SELECTOR,
  isBuiElement,
  isCollapsed,
  labelledByText,
} from '@/browser/dom'
import { readSlider, SLIDER_SELECTOR } from '@/browser/dom/slider'
import { JEV_MAX_CHOICES } from '@/const/jev'
import type { SliderRange } from '@/types/api/models.generated'
import { truncate } from '@/lib/text'
import type { ContextNode } from '@/types/browserContext'

import { prioritizeByViewport } from './collectorUtils'

const BUTTON_SELECTOR = [
  'button',
  '[role="button"]',
  'input[type="submit"]',
  'input[type="button"]',
  'summary',
].join(', ')
const LINK_SELECTOR = 'a[href]'
const SWITCH_SELECTOR = '[role="switch"]'
const CHECKABLE_SELECTOR =
  'input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"], [role="menuitemcheckbox"], [role="menuitemradio"]'
const RADIO_SELECTOR = 'input[type="radio"], [role="radio"], [role="menuitemradio"]'
const OPTION_SELECTOR = '[role="option"]'
const MENUITEM_SELECTOR = '[role="menuitem"]'
const TAB_SELECTOR = '[role="tab"]'
const ROW_SELECTOR = '[role="row"]'
const NESTABLE_ROLES = new Set(['button', 'link', 'menuitem', 'option', 'tab'])
const NESTED_CONTROL_SELECTOR = `${CHECKABLE_SELECTOR}, ${SWITCH_SELECTOR}`
const INTERACTIVE_SELECTOR = [
  BUTTON_SELECTOR,
  LINK_SELECTOR,
  CHECKABLE_SELECTOR,
  OPTION_SELECTOR,
  MENUITEM_SELECTOR,
  TAB_SELECTOR,
  SWITCH_SELECTOR,
  FILLABLE_SELECTOR,
  SLIDER_SELECTOR,
  'select',
].join(', ')
const FINGERPRINT_CONTAINER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], dialog, nav, [role="navigation"], header, footer, aside, main, form, [role="menu"], [role="listbox"]'
const MAX_POINTER_CONTROL_TEXT = 40
const CONTROL_CURSORS = new Set(['pointer', 'help'])
const MAX_ROW_NAME_CHARS = 120
const DECORATION_HOPS = 3
const MAX_TEXT_LEAF_CHARS = 200
const MAX_TEXT_CHARS = 4000
const MAX_MERGED_TEXT_CHARS = 80
const MAX_FIELD_VALUE_CHARS = 80
const MIN_HIT_PX = 2
const UNNAMED_CONTROL = 'unlabeled'
const UNNAMED_FIELD = 'unlabeled field'
const NON_RENDERING_TAGS = new Set(['script', 'style', 'template', 'noscript', 'svg'])

export const TEXT_ROLE = 'statictext'
export const FIELD_ROLES = new Set([
  'text',
  'textarea',
  'contenteditable',
  'search',
  'email',
  'number',
  'tel',
  'url',
  'password',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
])

export function isUnnamed(node: ContextNode): boolean {
  return !node.name || node.name === UNNAMED_FIELD || node.name === UNNAMED_CONTROL
}

export function toRef(target: string): string {
  return /^\d+$/.test(target) ? `#${target}` : target
}

function describeInputType(element: HTMLElement): string {
  if (element instanceof HTMLTextAreaElement) return 'textarea'
  if (element.getAttribute('contenteditable') === 'true') return 'contenteditable'
  return element.getAttribute('type') ?? 'text'
}

const SELECTOR_ROLES: [selector: string, role: string][] = [
  [HEADING_SELECTOR, 'heading'],
  [DIALOG_SELECTOR, 'dialog'],
  [SWITCH_SELECTOR, 'switch'],
  [BUTTON_SELECTOR, 'button'],
  [LINK_SELECTOR, 'link'],
  [RADIO_SELECTOR, 'radio'],
  [CHECKABLE_SELECTOR, 'checkbox'],
  [OPTION_SELECTOR, 'option'],
  [MENUITEM_SELECTOR, 'menuitem'],
  [TAB_SELECTOR, 'tab'],
]

function detectRole(
  element: HTMLElement,
  style: CSSStyleDeclaration = getComputedStyle(element),
  parentCursor: string | undefined = parentCursorOf(element),
): string | null {
  const matched = SELECTOR_ROLES.find(([selector]) => element.matches(selector))
  if (matched) return matched[1]
  if (isDataRow(element, style)) return 'row'
  if (element instanceof HTMLSelectElement) return 'combobox'
  if (element.matches(SLIDER_SELECTOR)) return 'slider'
  if (element.matches(FILLABLE_SELECTOR)) return describeInputType(element)
  return isPointerControl(element, style, parentCursor) ? 'button' : null
}

function parentCursorOf(element: HTMLElement): string | undefined {
  return element.parentElement ? getComputedStyle(element.parentElement).cursor : undefined
}

function fieldValue(element: HTMLElement, label: string): string | undefined {
  if (isSecretField(element, label)) return undefined
  const value = collapseWhitespace(readFieldText(element) ?? '')
  return value ? truncate(value, MAX_FIELD_VALUE_CHARS) : undefined
}

function isDataRow(element: HTMLElement, style: CSSStyleDeclaration): boolean {
  const isRow =
    element.matches(ROW_SELECTOR) ||
    (element instanceof HTMLTableRowElement &&
      style.cursor === 'pointer' &&
      element.querySelector('td') !== null)
  return isRow && !element.querySelector('[role="columnheader"], th')
}

function hasOwnHint(element: HTMLElement): boolean {
  return element.hasAttribute('aria-label') || element.hasAttribute('data-tooltip')
}

function isPointerControl(
  element: HTMLElement,
  style: CSSStyleDeclaration,
  parentCursor: string | undefined,
): boolean {
  if (!CONTROL_CURSORS.has(style.cursor)) return false
  if (
    parentCursor === style.cursor &&
    (!hasOwnHint(element) || collapseWhitespace(element.innerText ?? ''))
  ) {
    return false
  }
  if (element.querySelector(INTERACTIVE_SELECTOR)) return false
  const text = getAccessibleText(element)
  return text.length > 0 && text.length <= MAX_POINTER_CONTROL_TEXT
}

function isOwnDecoration(element: HTMLElement, top: Element): boolean {
  let scope: HTMLElement | null = element
  for (let hop = 0; scope && hop < DECORATION_HOPS; hop++) scope = scope.parentElement
  if (!scope || scope === document.body || scope === document.documentElement) return false
  if (!scope.contains(top)) return false
  if (top instanceof HTMLElement && getComputedStyle(top).position === 'fixed') return false
  const control = top.closest(INTERACTIVE_SELECTOR)
  return control === null || control === element || control.contains(element)
}

function hasHitSize(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width >= MIN_HIT_PX && rect.height >= MIN_HIT_PX
}

export function hitArea(element: HTMLElement): HTMLElement | null {
  if (hasHitSize(element)) return element
  const label =
    (element instanceof HTMLInputElement ? element.labels?.[0] : null) ?? element.closest('label')
  if (label instanceof HTMLElement && hasHitSize(label)) return label
  let ancestor = element.parentElement
  for (let hop = 0; ancestor && hop < DECORATION_HOPS; hop++, ancestor = ancestor.parentElement) {
    if (hasHitSize(ancestor)) return ancestor
  }
  return null
}

function isCovered(target: HTMLElement): boolean {
  const element = hitArea(target)
  if (!element) return false
  const rect = element.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return false
  const top = document.elementsFromPoint(x, y).find((hit) => !isBuiElement(hit))
  if (!top || element.contains(top) || top.contains(element)) return false
  if (isOwnDecoration(element, top)) return false
  const labels = element instanceof HTMLInputElement ? element.labels : null
  return !labels || !Array.from(labels).some((label) => label.contains(top))
}

function mergedText(
  element: HTMLElement,
  style: CSSStyleDeclaration,
  own: string,
  children: ContextNode[],
): string {
  if (!own && children.length < 2) return ''
  if (!children.every((node) => node.role === TEXT_ROLE)) return ''
  const text = collapseWhitespace(element.innerText ?? '')
  return text.length <= MAX_MERGED_TEXT_CHARS && isVisible(element, style) ? text : ''
}

export function ownText(element: HTMLElement): string {
  let text = ''
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) text += child.textContent ?? ''
  }
  return collapseWhitespace(text)
}

function readableText(element: HTMLElement, style: CSSStyleDeclaration, hidden: boolean): string {
  const own = ownText(element)
  if (!own || hidden || !isVisible(element, style)) return ''
  return element.closest('label')?.control ? '' : own
}

function shouldSkipSubtree(element: HTMLElement, style: CSSStyleDeclaration): boolean {
  if (style.display === 'none') return true
  if (style.display === 'contents' || style.position === 'fixed') return false
  return element.offsetParent === null
}

type DescribeNode = (element: HTMLElement, role: string) => ContextNode

function describeNamed(element: HTMLElement, role: string): ContextNode {
  return { role, name: getAccessibleText(element), ...getElementState(element) }
}

function controlName(element: HTMLElement): string {
  return getFieldLabel(element) || getAccessibleText(element) || UNNAMED_CONTROL
}

function describeCheckable(element: HTMLElement, role: string): ContextNode {
  return { role, name: controlName(element), ...getElementState(element) }
}

function describeSlider(element: HTMLElement, role: string): ContextNode {
  const range = readSlider(element)
  const value = range ? (range.text ?? `${range.now} of ${range.min} to ${range.max}`) : undefined
  return { role, name: controlName(element), value }
}

function describeRow(element: HTMLElement, role: string): ContextNode {
  const name = labelledByText(element) || getAccessibleText(element)
  return { role, name: truncate(name, MAX_ROW_NAME_CHARS), ...getElementState(element) }
}

function isModalDialog(element: HTMLElement): boolean {
  if (element.getAttribute('aria-modal') === 'true') return true
  if (element.getAttribute('role') === 'alertdialog') return true
  return element instanceof HTMLDialogElement && element.matches(':modal')
}

function describeDialog(element: HTMLElement, role: string): ContextNode {
  const label = element.getAttribute('aria-label')
  const heading = element.querySelector(HEADING_SELECTOR)
  const name = label?.trim() || heading?.textContent?.trim() || 'Untitled dialog'
  return { role, name, modal: isModalDialog(element) || undefined }
}

function describeField(element: HTMLElement, role: string): ContextNode {
  const label = getFieldLabel(element)
  return {
    role,
    name: label || UNNAMED_FIELD,
    placeholder: element.getAttribute('placeholder') ?? undefined,
    value: fieldValue(element, label),
    required:
      (element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement) &&
      element.required,
  }
}

const ROLE_DESCRIBERS: Record<string, DescribeNode> = {
  heading: describeNamed,
  button: describeNamed,
  link: describeNamed,
  option: describeNamed,
  menuitem: describeNamed,
  tab: describeNamed,
  checkbox: describeCheckable,
  radio: describeCheckable,
  switch: describeCheckable,
  slider: describeSlider,
  row: describeRow,
  dialog: describeDialog,
}

function describeNode(element: HTMLElement, role: string): ContextNode {
  return (ROLE_DESCRIBERS[role] ?? describeField)(element, role)
}

function deriveGroupName(element: HTMLElement, children: ContextNode[]): string | undefined {
  const ariaLabel = element.getAttribute('aria-label')
  if (ariaLabel) return ariaLabel.trim()

  const labelled = labelledByText(element)
  if (labelled) return labelled

  const heading = children.find((child) => child.role === 'heading')
  return heading?.name || undefined
}

const elementRefs = new WeakMap<HTMLElement, string>()
const refToElement = new Map<string, HTMLElement>()
const refIdentity = new Map<string, { tag: string; fingerprint: string }>()
let nextRefId = 0

export function refForElement(element: HTMLElement): string {
  const existing = elementRefs.get(element)
  if (existing) return existing
  nextRefId += 1
  const ref = `#${nextRefId}`
  elementRefs.set(element, ref)
  refToElement.set(ref, element)
  refIdentity.set(ref, { tag: element.tagName, fingerprint: fingerprintOf(element) })
  return ref
}

type FieldDescription = {
  label: string
  placeholder?: string
  kind: string
  hints: string[]
  options?: string[]
  range?: SliderRange
}

const MAX_LISTED_OPTIONS = 60

function fieldKind(element: HTMLElement): string {
  return element.matches(FILLABLE_SELECTOR) ? describeInputType(element) : 'text'
}

function optionTexts(element: HTMLSelectElement): string[] {
  return Array.from(element.options)
    .filter((option) => !option.disabled)
    .map((option) => option.text.trim())
    .filter((text) => text !== '')
    .slice(0, MAX_LISTED_OPTIONS)
}

export function describeFieldForValue(ref: string): FieldDescription {
  const element = resolveByRef(ref)
  if (!element) return { label: ref, kind: 'text', hints: [] }
  const select = element instanceof HTMLSelectElement
  const range = readSlider(element) ?? undefined
  return {
    hints: fieldLabelHints(element),
    label: fieldCaption(element) || getAccessibleText(element) || ref,
    placeholder: element.getAttribute('placeholder') ?? undefined,
    kind: range ? 'slider' : select ? 'select' : fieldKind(element),
    options: select ? optionTexts(element) : undefined,
    range,
  }
}

export function describeRefTarget(ref: string): string {
  const element = resolveByRef(ref)
  if (!element) return ref
  return getFieldLabel(element) || getAccessibleText(element) || ref
}

function forgetDetachedRefs() {
  for (const [ref, element] of refToElement) {
    if (element.isConnected) continue
    refToElement.delete(ref)
    elementRefs.delete(element)
  }
}

export function resolveByRef(ref: string): HTMLElement | null {
  const element = refToElement.get(ref)
  if (element?.isConnected) return element
  return rebuiltElement(ref) ?? element ?? null
}

function rebuiltElement(ref: string): HTMLElement | null {
  const identity = refIdentity.get(ref)
  if (!identity) return null
  const matches = Array.from(document.getElementsByTagName(identity.tag)).filter(
    (candidate): candidate is HTMLElement =>
      candidate instanceof HTMLElement && fingerprintOf(candidate) === identity.fingerprint,
  )
  return matches.length === 1 ? (matches[0] ?? null) : null
}

export function refOf(element: Element | null): string | undefined {
  return element instanceof HTMLElement ? elementRefs.get(element) : undefined
}

function fingerprintOf(element: HTMLElement): string {
  const role = detectRole(element) ?? element.tagName.toLowerCase()
  const name = collapseWhitespace(getFieldLabel(element) || getAccessibleText(element) || '')
  const container = element.parentElement?.closest(FINGERPRINT_CONTAINER_SELECTOR)
  const containerName = container
    ? `${container.getAttribute('role') ?? container.tagName.toLowerCase()} ${container.getAttribute('aria-label') ?? ''}`.trim()
    : 'page'
  return `${role}|${name}|${containerName}`
}

export function fingerprintOfRef(ref: string): string | undefined {
  const element = resolveByRef(ref)
  return element ? fingerprintOf(element) : undefined
}

export function flattenTree(node: ContextNode, out: ContextNode[] = []): ContextNode[] {
  out.push(node)
  for (const child of node.children ?? []) flattenTree(child, out)
  return out
}

export type ContextSnapshot = {
  tree: ContextNode
  elements: Map<ContextNode, HTMLElement>
}

type WalkState = {
  nodeElements: Map<ContextNode, HTMLElement>
  dialogLeaves: Map<ContextNode, HTMLElement>
  backgroundLeaves: Map<ContextNode, HTMLElement>
  textLeaves: Map<ContextNode, HTMLElement>
}

export function buildContextTree(): ContextNode {
  return buildContextSnapshot().tree
}

export function buildContextSnapshot({
  capLeaves = true,
}: { capLeaves?: boolean } = {}): ContextSnapshot {
  forgetDetachedRefs()
  const state: WalkState = {
    nodeElements: new Map(),
    dialogLeaves: new Map(),
    backgroundLeaves: new Map(),
    textLeaves: new Map(),
  }
  const topLevel = walkChildren(state, document.body, {
    insideDialog: false,
    allowText: true,
    parentCursor: getComputedStyle(document.body).cursor,
    hidden: false,
  })
  const tree: ContextNode = { role: 'root', children: topLevel.length > 0 ? topLevel : undefined }
  state.nodeElements.set(tree, document.body)

  if (capLeaves) {
    dropCoveredLeaves(state, tree)
    capText(state, tree)
    capLeafCount(state, tree)
  }
  return { tree, elements: state.nodeElements }
}

type WalkContext = {
  insideDialog: boolean
  allowText: boolean
  parentCursor: string
  hidden: boolean
}

const ON_HOVER_SUFFIX = ' (appears on hover)'

function actionableLeaf(
  state: WalkState,
  element: HTMLElement,
  role: string,
  style: CSSStyleDeclaration,
  context: WalkContext,
): ContextNode | null {
  if (isVisible(element, style)) return describeLeaf(state, element, role, context)
  if (!isCollapsed(element, style)) return null
  const leaf = describeLeaf(state, element, role, context)
  leaf.name = `${leaf.name ?? ''}${ON_HOVER_SUFFIX}`
  return leaf
}

function walkChildren(state: WalkState, parent: Element, context: WalkContext): ContextNode[] {
  const nodes: ContextNode[] = []

  for (const child of Array.from(parent.children)) {
    if (!(child instanceof HTMLElement)) continue
    if (NON_RENDERING_TAGS.has(child.tagName.toLowerCase())) continue
    const style = getComputedStyle(child)
    if (shouldSkipSubtree(child, style)) continue

    const role = detectRole(child, style, context.parentCursor)
    const ariaHidden = child.getAttribute('aria-hidden') === 'true'
    if (role && ariaHidden) continue
    const inner = { ...context, parentCursor: style.cursor, hidden: context.hidden || ariaHidden }

    const leaf = role ? actionableLeaf(state, child, role, style, inner) : null
    if (leaf) {
      nodes.push(leaf)
      continue
    }

    const own = context.allowText ? readableText(child, style, inner.hidden) : ''
    const childNodes = walkChildren(state, child, inner)
    const merged = context.allowText ? mergedText(child, style, own, childNodes) : ''
    if (merged) {
      for (const node of childNodes) {
        state.textLeaves.delete(node)
        state.nodeElements.delete(node)
      }
      nodes.push(textNode(state, child, merged))
      continue
    }
    if (own) childNodes.unshift(textNode(state, child, own))
    if (childNodes.length === 0) continue
    if (childNodes.length === 1) {
      nodes.push(...childNodes)
      continue
    }
    const groupNode: ContextNode = {
      role: 'group',
      name: deriveGroupName(child, childNodes),
      children: childNodes,
    }
    state.nodeElements.set(groupNode, child)
    nodes.push(groupNode)
  }

  return nodes
}

function describeLeaf(
  state: WalkState,
  element: HTMLElement,
  role: string,
  context: WalkContext,
): ContextNode {
  const node = describeNode(element, role)
  state.nodeElements.set(node, element)
  if (role !== 'dialog') registerLeaf(state, node, element, context.insideDialog)
  if (role === 'dialog' || role === 'heading' || role === 'row') {
    const innerChildren = walkChildren(state, element, {
      ...context,
      insideDialog: context.insideDialog || role === 'dialog',
      allowText: role === 'dialog' && context.allowText,
    })
    if (innerChildren.length > 0) node.children = innerChildren
  }
  if (NESTABLE_ROLES.has(role)) {
    const nested = describeNestedControls(state, element, context.insideDialog)
    if (nested.length > 0) node.children = nested
  }
  return node
}

function registerLeaf(
  state: WalkState,
  node: ContextNode,
  element: HTMLElement,
  insideDialog: boolean,
) {
  node.ref = refForElement(element)
  ;(insideDialog ? state.dialogLeaves : state.backgroundLeaves).set(node, element)
}

function describeNestedControls(
  state: WalkState,
  parent: HTMLElement,
  insideDialog: boolean,
): ContextNode[] {
  const nested: ContextNode[] = []
  for (const element of parent.querySelectorAll<HTMLElement>(NESTED_CONTROL_SELECTOR)) {
    if (!isVisible(element) || element.getAttribute('aria-hidden') === 'true') continue
    const node = describeNode(element, detectRole(element) ?? 'checkbox')
    state.nodeElements.set(node, element)
    registerLeaf(state, node, element, insideDialog)
    nested.push(node)
  }
  return nested
}

function textNode(state: WalkState, element: HTMLElement, text: string): ContextNode {
  const node: ContextNode = { role: TEXT_ROLE, name: truncate(text, MAX_TEXT_LEAF_CHARS) }
  state.nodeElements.set(node, element)
  state.textLeaves.set(node, element)
  return node
}

function dropCoveredLeaves(state: WalkState, tree: ContextNode) {
  const covered = new Set<ContextNode>()
  for (const leaves of [state.dialogLeaves, state.backgroundLeaves]) {
    for (const [node, element] of leaves) if (isCovered(element)) covered.add(node)
  }
  if (covered.size === 0) return
  const removed = new Set<ContextNode>()
  tree.children = pruneTree(tree.children ?? [], (node) => !covered.has(node), state, removed)
  for (const node of removed) {
    state.dialogLeaves.delete(node)
    state.backgroundLeaves.delete(node)
  }
}

function capText(state: WalkState, tree: ContextNode) {
  const length = (node: ContextNode) => node.name?.length ?? 0
  let total = 0
  for (const node of state.textLeaves.keys()) total += length(node)
  if (total <= MAX_TEXT_CHARS) return
  const kept = keepNearest(state.textLeaves, MAX_TEXT_CHARS, length).kept
  tree.children = pruneTree(
    tree.children ?? [],
    (node) => node.role !== TEXT_ROLE || kept.has(node),
    state,
  )
}

function capLeafCount(state: WalkState, tree: ContextNode) {
  if (state.dialogLeaves.size + state.backgroundLeaves.size <= JEV_MAX_CHOICES) return
  const dialog = keepNearest(state.dialogLeaves, JEV_MAX_CHOICES, () => 1)
  const background = keepNearest(state.backgroundLeaves, JEV_MAX_CHOICES - dialog.used, () => 1)
  tree.children = pruneTree(
    tree.children ?? [],
    (node) => node.role === TEXT_ROLE || dialog.kept.has(node) || background.kept.has(node),
    state,
  )
}

function keepNearest(
  entries: Map<ContextNode, HTMLElement>,
  budget: number,
  weight: (node: ContextNode) => number,
): { kept: Set<ContextNode>; used: number } {
  const nodeFor = new Map(Array.from(entries, ([node, element]) => [element, node]))
  const kept = new Set<ContextNode>()
  let used = 0
  for (const element of prioritizeByViewport(Array.from(entries.values()))) {
    const node = nodeFor.get(element)
    if (!node) continue
    const cost = weight(node)
    if (used + cost > budget) continue
    kept.add(node)
    used += cost
  }
  return { kept, used }
}

function collectSubtree(node: ContextNode, out: Set<ContextNode>) {
  out.add(node)
  for (const child of node.children ?? []) collectSubtree(child, out)
}

function pruneTree(
  nodes: ContextNode[],
  keepLeaf: (node: ContextNode) => boolean,
  state: WalkState,
  removed?: Set<ContextNode>,
): ContextNode[] {
  const result: ContextNode[] = []
  for (const node of nodes) {
    const isContainer = node.role === 'group' || node.role === 'dialog'
    if (!isContainer && !keepLeaf(node)) {
      if (removed) collectSubtree(node, removed)
      continue
    }
    if (!node.children) {
      result.push(node)
      continue
    }
    const children = pruneTree(node.children, keepLeaf, state, removed)
    if (node.role === 'group' && children.length === 0) continue
    result.push(withChildren(node, children, state))
  }
  return result
}

function withChildren(node: ContextNode, children: ContextNode[], state: WalkState): ContextNode {
  const unchanged =
    children.length === node.children?.length &&
    children.every((child, index) => child === node.children?.[index])
  if (unchanged) return node
  const copy: ContextNode = { ...node, children: children.length > 0 ? children : undefined }
  const element = state.nodeElements.get(node)
  if (element) state.nodeElements.set(copy, element)
  return copy
}

export function elementAtPoint(x: number, y: number): HTMLElement | null {
  const hit = document
    .elementsFromPoint(x, y)
    .find((element) => element instanceof HTMLElement && !isBuiElement(element))
  return hit instanceof HTMLElement ? hit : null
}

export function findDialogNode(tree: ContextNode): ContextNode | undefined {
  if (tree.role === 'dialog') return tree
  for (const child of tree.children ?? []) {
    const found = findDialogNode(child)
    if (found) return found
  }
  return undefined
}
