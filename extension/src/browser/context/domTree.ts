import {
  collapseWhitespace,
  FILLABLE_SELECTOR,
  getAccessibleText,
  getElementState,
  getFieldLabel,
  isRenderable,
  isVisible,
} from '@/browser/actions/elementFinder'
import type { ContextNode } from '@/types/browserContext'

import { prioritizeByViewport } from './collectorUtils'

const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6, [role="heading"]'
const BUTTON_SELECTOR = [
  'button',
  '[role="button"]',
  'input[type="submit"]',
  'input[type="button"]',
  'summary',
].join(', ')
const LINK_SELECTOR = 'a[href]'
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]'
const CHECKABLE_SELECTOR =
  'input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="radio"], [role="menuitemcheckbox"], [role="menuitemradio"]'
const RADIO_SELECTOR = 'input[type="radio"], [role="radio"], [role="menuitemradio"]'
// Composite-widget descendants (listbox/combobox options, menu items, tabs) - same actionable
// leaf shape as a button/link, just a different ARIA role. Command palettes (cmdk/shadcn Command),
// dropdown menus, and tab bars all use these and were previously invisible to detectRole entirely.
const OPTION_SELECTOR = '[role="option"]'
const MENUITEM_SELECTOR = '[role="menuitem"]'
const TAB_SELECTOR = '[role="tab"]'
const NON_RENDERING_TAGS = new Set(['script', 'style', 'template', 'noscript', 'svg'])
const MAX_LEAF_NODES = 120

function describeInputType(element: HTMLElement): string {
  if (element instanceof HTMLTextAreaElement) return 'textarea'
  if (element.getAttribute('contenteditable') === 'true') return 'contenteditable'
  return element.getAttribute('type') ?? 'text'
}

function detectRole(element: HTMLElement): string | null {
  if (element.matches(HEADING_SELECTOR)) return 'heading'
  if (element.matches(DIALOG_SELECTOR)) return 'dialog'
  if (element.matches(BUTTON_SELECTOR)) return 'button'
  if (element.matches(LINK_SELECTOR)) return 'link'
  if (element.matches(CHECKABLE_SELECTOR)) return element.matches(RADIO_SELECTOR) ? 'radio' : 'checkbox'
  if (element.matches(OPTION_SELECTOR)) return 'option'
  if (element.matches(MENUITEM_SELECTOR)) return 'menuitem'
  if (element.matches(TAB_SELECTOR)) return 'tab'
  if (element.matches(FILLABLE_SELECTOR)) return describeInputType(element)
  return null
}

function shouldSkipSubtree(element: HTMLElement): boolean {
  if (NON_RENDERING_TAGS.has(element.tagName.toLowerCase())) return true
  return !isRenderable(element)
}

function describeNode(element: HTMLElement, role: string): ContextNode {
  if (role === 'heading' || role === 'button' || role === 'link' || role === 'option' || role === 'menuitem' || role === 'tab') {
    return { role, name: getAccessibleText(element), ...getElementState(element) }
  }
  if (role === 'checkbox' || role === 'radio') {
    return { role, name: getFieldLabel(element) || 'unlabeled', ...getElementState(element) }
  }
  if (role === 'dialog') {
    const label = element.getAttribute('aria-label')
    const heading = element.querySelector(HEADING_SELECTOR)
    return {
      role,
      name: label?.trim() || heading?.textContent?.trim() || 'Untitled dialog',
    }
  }
  // fillable field (input/textarea/contenteditable variants)
  return {
    role,
    name: getFieldLabel(element) || 'unlabeled field',
    placeholder: element.getAttribute('placeholder') ?? undefined,
    required:
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
      element.required,
  }
}

function deriveGroupName(element: HTMLElement, children: ContextNode[]): string | undefined {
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

  // Most sections are introduced by their own heading child - name the group after it so a
  // diff can say "Incident Details hid 9 items" instead of just "group hid 9 items".
  const heading = children.find((child) => child.role === 'heading')
  return heading?.name || undefined
}

let lastRefTable = new Map<string, HTMLElement>()

export function resolveByRef(ref: string): HTMLElement | null {
  return lastRefTable.get(ref) ?? null
}

export type ContextSnapshot = {
  tree: ContextNode
  elements: Map<ContextNode, HTMLElement>
}

export function buildContextTree(): ContextNode {
  return buildContextSnapshot().tree
}

export function buildContextSnapshot(): ContextSnapshot {
  const refTable = new Map<string, HTMLElement>()
  const leafElements = new Map<ContextNode, HTMLElement>()
  const nodeElements = new Map<ContextNode, HTMLElement>()
  let refCounter = 0

  function walkChildren(parent: Element): ContextNode[] {
    const nodes: ContextNode[] = []

    for (const child of Array.from(parent.children)) {
      if (!(child instanceof HTMLElement) || shouldSkipSubtree(child)) continue

      const role = detectRole(child)

      if (role) {
        // aria-hidden on THIS element specifically (not an ancestor - see shouldSkipSubtree) is a
        // deliberate, narrow signal, unlike the container case fixed above: it's how libraries mark
        // a hidden "bubble" input (e.g. Radix Checkbox's native mirror input, kept only for <form>
        // compatibility) as not meant for any user, sighted or not - and since it's deliberately
        // sized non-zero (1x1px + clip-path) to dodge naive visibility checks, isVisible() alone
        // isn't enough to catch it.
        if (!isVisible(child) || child.getAttribute('aria-hidden') === 'true') continue
        const node = describeNode(child, role)
        nodeElements.set(node, child)
        if (role !== 'dialog') {
          refCounter += 1
          node.ref = `#${refCounter}`
          refTable.set(node.ref, child)
          leafElements.set(node, child)
        } else {
          const dialogChildren = walkChildren(child)
          if (dialogChildren.length > 0) node.children = dialogChildren
        }
        nodes.push(node)
        continue
      }

      const childNodes = walkChildren(child)
      if (childNodes.length === 0) continue
      if (childNodes.length === 1) {
        nodes.push(...childNodes)
        continue
      }
      const groupNode: ContextNode = { role: 'group', name: deriveGroupName(child, childNodes), children: childNodes }
      nodeElements.set(groupNode, child)
      nodes.push(groupNode)
    }

    return nodes
  }

  const topLevel = walkChildren(document.body)
  const tree: ContextNode = { role: 'root', children: topLevel.length > 0 ? topLevel : undefined }
  nodeElements.set(tree, document.body)

  if (leafElements.size > MAX_LEAF_NODES) {
    const prioritized = prioritizeByViewport(Array.from(leafElements.values()))
    const keepElements = new Set(prioritized.slice(0, MAX_LEAF_NODES))
    const keep = new Set<ContextNode>()

    for (const [node, element] of leafElements) {
      if (keepElements.has(element)) keep.add(node)
      else if (node.ref) refTable.delete(node.ref)
    }

    tree.children = pruneToKeepSet(tree.children ?? [], keep, nodeElements)
  }

  lastRefTable = refTable
  return { tree, elements: nodeElements }
}

function pruneToKeepSet(
  nodes: ContextNode[],
  keep: Set<ContextNode>,
  nodeElements: Map<ContextNode, HTMLElement>,
): ContextNode[] {
  const result: ContextNode[] = []

  for (const node of nodes) {
    if (node.role === 'group' || node.role === 'dialog') {
      const children = node.children ? pruneToKeepSet(node.children, keep, nodeElements) : []
      if (node.role === 'group' && children.length === 0) continue
      const pruned: ContextNode =
        children.length > 0 ? { ...node, children } : { ...node, children: undefined }
      const element = nodeElements.get(node)
      if (element) nodeElements.set(pruned, element)
      result.push(pruned)
      continue
    }
    if (keep.has(node)) result.push(node)
  }

  return result
}

export function findDialogNode(tree: ContextNode): ContextNode | undefined {
  if (tree.role === 'dialog') return tree
  for (const child of tree.children ?? []) {
    const found = findDialogNode(child)
    if (found) return found
  }
  return undefined
}
