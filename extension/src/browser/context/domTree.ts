import {
  FILLABLE_SELECTOR,
  getAccessibleText,
  getElementState,
  getFieldLabel,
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
  if (element.matches(FILLABLE_SELECTOR)) return describeInputType(element)
  return null
}

function shouldSkipSubtree(element: HTMLElement): boolean {
  if (NON_RENDERING_TAGS.has(element.tagName.toLowerCase())) return true
  if (element.getAttribute('aria-hidden') === 'true') return true
  const role = element.getAttribute('role')
  if (role === 'presentation' || role === 'none') return true
  return !isVisible(element)
}

function describeNode(element: HTMLElement, role: string): ContextNode {
  if (role === 'heading' || role === 'button' || role === 'link') {
    return { role, name: getAccessibleText(element), ...getElementState(element) }
  }
  if (role === 'dialog') {
    const label = element.getAttribute('aria-label')
    const heading = element.querySelector('h1, h2, h3, h4, h5, h6')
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

let lastRefTable = new Map<string, HTMLElement>()

export function resolveByRef(ref: string): HTMLElement | null {
  return lastRefTable.get(ref) ?? null
}

export function buildContextTree(): ContextNode {
  const refTable = new Map<string, HTMLElement>()
  const leafElements = new Map<ContextNode, HTMLElement>()
  let refCounter = 0

  function walkChildren(parent: Element): ContextNode[] {
    const nodes: ContextNode[] = []

    for (const child of Array.from(parent.children)) {
      if (!(child instanceof HTMLElement) || shouldSkipSubtree(child)) continue

      const role = detectRole(child)

      if (role) {
        const node = describeNode(child, role)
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
      nodes.push({ role: 'group', children: childNodes })
    }

    return nodes
  }

  const topLevel = walkChildren(document.body)
  const tree: ContextNode = { role: 'root', children: topLevel.length > 0 ? topLevel : undefined }

  if (leafElements.size > MAX_LEAF_NODES) {
    const prioritized = prioritizeByViewport(Array.from(leafElements.values()))
    const keepElements = new Set(prioritized.slice(0, MAX_LEAF_NODES))
    const keep = new Set<ContextNode>()

    for (const [node, element] of leafElements) {
      if (keepElements.has(element)) keep.add(node)
      else if (node.ref) refTable.delete(node.ref)
    }

    tree.children = pruneToKeepSet(tree.children ?? [], keep)
  }

  lastRefTable = refTable
  return tree
}

function pruneToKeepSet(nodes: ContextNode[], keep: Set<ContextNode>): ContextNode[] {
  const result: ContextNode[] = []

  for (const node of nodes) {
    if (node.role === 'group' || node.role === 'dialog') {
      const children = node.children ? pruneToKeepSet(node.children, keep) : []
      if (node.role === 'group' && children.length === 0) continue
      result.push(children.length > 0 ? { ...node, children } : { ...node, children: undefined })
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
