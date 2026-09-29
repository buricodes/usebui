import {
  collapseWhitespace,
  FILLABLE_SELECTOR,
  getAccessibleText,
  getElementState,
  getFieldLabel,
  isRenderable,
  isSecretField,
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
const ROW_SELECTOR = '[role="grid"] [role="row"], [role="treegrid"] [role="row"]'
const INTERACTIVE_SELECTOR = [
  BUTTON_SELECTOR,
  LINK_SELECTOR,
  CHECKABLE_SELECTOR,
  OPTION_SELECTOR,
  MENUITEM_SELECTOR,
  TAB_SELECTOR,
  FILLABLE_SELECTOR,
  'select',
].join(', ')
const MAX_POINTER_CONTROL_TEXT = 40
const MAX_FIELD_VALUE_CHARS = 80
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
  if (element.matches(ROW_SELECTOR) && !element.querySelector('[role="columnheader"]')) return 'row'
  if (element.matches(FILLABLE_SELECTOR)) return describeInputType(element)
  if (isPointerControl(element)) return 'button'
  return null
}

function fieldValue(element: HTMLElement): string | undefined {
  if (isSecretField(element)) return undefined
  const raw =
    element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
      ? element.value
      : element.innerText
  const value = collapseWhitespace(raw ?? '')
  if (!value) return undefined
  return value.length > MAX_FIELD_VALUE_CHARS ? `${value.slice(0, MAX_FIELD_VALUE_CHARS)}…` : value
}

function isPointerControl(element: HTMLElement): boolean {
  if (getComputedStyle(element).cursor !== 'pointer') return false
  const parent = element.parentElement
  if (parent && getComputedStyle(parent).cursor === 'pointer') return false
  if (element.querySelector(INTERACTIVE_SELECTOR)) return false
  const text = getAccessibleText(element)
  return text.length > 0 && text.length <= MAX_POINTER_CONTROL_TEXT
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
  if (role === 'row') {
    return {
      role,
      name: labelledByText(element) || getAccessibleText(element),
      ...getElementState(element),
    }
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
    value: fieldValue(element),
    required:
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
      element.required,
  }
}

function labelledByText(element: HTMLElement): string | undefined {
  const labelledBy = element.getAttribute('aria-labelledby')
  if (!labelledBy) return undefined
  const text = labelledBy
    .split(/\s+/)
    .map((refId) => document.getElementById(refId)?.innerText?.trim())
    .filter(Boolean)
    .join(' ')
  return text ? collapseWhitespace(text) : undefined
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

export type FieldDescription = { label: string; placeholder?: string; kind: string }

export function describeFieldForValue(ref: string): FieldDescription {
  const element = resolveByRef(ref)
  if (!element) return { label: ref, kind: 'text' }
  return {
    label: getFieldLabel(element) || getAccessibleText(element) || ref,
    placeholder: element.getAttribute('placeholder') ?? undefined,
    kind: element.matches(FILLABLE_SELECTOR) ? describeInputType(element) : 'text',
  }
}

export function refForElement(element: HTMLElement): string {
  return getOrAssignRef(element)
}

export function describeRefTarget(ref: string): string {
  const element = resolveByRef(ref)
  if (!element) return ref
  return getFieldLabel(element) || getAccessibleText(element) || ref
}

export function resolveByRef(ref: string): HTMLElement | null {
  return refToElement.get(ref) ?? null
}

export function refOf(element: Element | null): string | undefined {
  return element instanceof HTMLElement ? elementRefs.get(element) : undefined
}

const FINGERPRINT_CONTAINER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], dialog, nav, [role="navigation"], header, footer, aside, main, form, [role="menu"], [role="listbox"]'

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

export type ContextSnapshot = {
  tree: ContextNode
  elements: Map<ContextNode, HTMLElement>
}

export function buildContextTree(): ContextNode {
  return buildContextSnapshot().tree
}

export type SnapshotOptions = { capLeaves?: boolean }

export function buildContextSnapshot({ capLeaves = true }: SnapshotOptions = {}): ContextSnapshot {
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
        if (role === 'dialog' || role === 'heading' || role === 'row') {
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
  if (capLeaves && totalLeaves > MAX_LEAF_NODES) {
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
