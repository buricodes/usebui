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
const OPTION_SELECTOR = '[role="option"]'
const MENUITEM_SELECTOR = '[role="menuitem"]'
const TAB_SELECTOR = '[role="tab"]'
const NON_RENDERING_TAGS = new Set(['script', 'style', 'template', 'noscript', 'svg'])
// Jev's "target" choice question caps at 255 options, one per ref — keep well under that.
const MAX_LEAF_NODES = 250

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
  if (element.matches(CHECKABLE_SELECTOR))
    return element.matches(RADIO_SELECTOR) ? 'radio' : 'checkbox'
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
  if (
    role === 'heading' ||
    role === 'button' ||
    role === 'link' ||
    role === 'option' ||
    role === 'menuitem' ||
    role === 'tab'
  ) {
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

  const heading = children.find((child) => child.role === 'heading')
  return heading?.name || undefined
}

const elementRefs = new WeakMap<HTMLElement, string>()
const refToElement = new Map<string, HTMLElement>()
let nextRefId = 0

function getOrAssignRef(element: HTMLElement): string {
  const existing = elementRefs.get(element)
  if (existing) return existing
  nextRefId += 1
  const ref = `#${nextRefId}`
  elementRefs.set(element, ref)
  refToElement.set(ref, element)
  return ref
}

export function describeRefTarget(ref: string): string {
  const element = resolveByRef(ref)
  if (!element) return ref
  return getFieldLabel(element) || getAccessibleText(element) || ref
}

export function resolveByRef(ref: string): HTMLElement | null {
  return refToElement.get(ref) ?? null
}

export type ContextSnapshot = {
  tree: ContextNode
  elements: Map<ContextNode, HTMLElement>
}

export function buildContextTree(): ContextNode {
  return buildContextSnapshot().tree
}

export function buildContextSnapshot(): ContextSnapshot {
  const dialogLeafElements = new Map<ContextNode, HTMLElement>()
  const backgroundLeafElements = new Map<ContextNode, HTMLElement>()
  const nodeElements = new Map<ContextNode, HTMLElement>()

  function walkChildren(parent: Element, insideDialog: boolean): ContextNode[] {
    const nodes: ContextNode[] = []

    for (const child of Array.from(parent.children)) {
      if (!(child instanceof HTMLElement) || shouldSkipSubtree(child)) continue

      const role = detectRole(child)

      if (role) {
        if (!isVisible(child) || child.getAttribute('aria-hidden') === 'true') continue
        const node = describeNode(child, role)
        nodeElements.set(node, child)
        if (role !== 'dialog') {
          node.ref = getOrAssignRef(child)
          ;(insideDialog ? dialogLeafElements : backgroundLeafElements).set(node, child)
        }
        if (role === 'dialog' || role === 'heading') {
          const innerChildren = walkChildren(child, insideDialog || role === 'dialog')
          if (innerChildren.length > 0) node.children = innerChildren
        }
        nodes.push(node)
        continue
      }

      const childNodes = walkChildren(child, insideDialog)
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
      nodeElements.set(groupNode, child)
      nodes.push(groupNode)
    }

    return nodes
  }

  const topLevel = walkChildren(document.body, false)
  const tree: ContextNode = { role: 'root', children: topLevel.length > 0 ? topLevel : undefined }
  nodeElements.set(tree, document.body)

  const totalLeaves = dialogLeafElements.size + backgroundLeafElements.size
  if (totalLeaves > MAX_LEAF_NODES) {
    let keep: Set<ContextNode>

    if (dialogLeafElements.size >= MAX_LEAF_NODES) {
      const prioritized = prioritizeByViewport(Array.from(dialogLeafElements.values()))
      const keepElements = new Set(prioritized.slice(0, MAX_LEAF_NODES))
      keep = new Set(
        Array.from(dialogLeafElements)
          .filter(([, element]) => keepElements.has(element))
          .map(([node]) => node),
      )
    } else {
      keep = new Set(dialogLeafElements.keys())
      const remaining = MAX_LEAF_NODES - dialogLeafElements.size
      const prioritizedBackground = prioritizeByViewport(
        Array.from(backgroundLeafElements.values()),
      )
      const keepBackgroundElements = new Set(prioritizedBackground.slice(0, remaining))
      for (const [node, element] of backgroundLeafElements) {
        if (keepBackgroundElements.has(element)) keep.add(node)
      }
    }

    tree.children = pruneToKeepSet(tree.children ?? [], keep, nodeElements)
  }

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
