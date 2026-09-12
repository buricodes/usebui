import type { ContextNode } from '@/types/browserContext'

import type { ContextSnapshot } from './domTree'

export type ContextChangeKind = 'added' | 'removed' | 'changed'

export type ContextChangeAnchor = {
  role: string
  name?: string
  expanded?: boolean
}

export type ContextChange = {
  kind: ContextChangeKind
  anchor: ContextChangeAnchor | null
  node: ContextNode
  previous?: ContextNode
  descendantCount: number
  description: string
}

function invertElements(elements: Map<ContextNode, HTMLElement>): Map<HTMLElement, ContextNode> {
  const inverted = new Map<HTMLElement, ContextNode>()
  for (const [node, element] of elements) inverted.set(element, node)
  return inverted
}

function toAnchor(node: ContextNode | null): ContextChangeAnchor | null {
  if (!node || node.role === 'root') return null
  return { role: node.role, name: node.name, expanded: node.expanded }
}

function countMeaningfulDescendants(node: ContextNode): number {
  let count = node.role === 'group' || node.role === 'root' ? 0 : 1
  for (const child of node.children ?? []) count += countMeaningfulDescendants(child)
  return count
}

function describeNodeLabel(node: ContextChangeAnchor | ContextNode): string {
  return node.name ? `${node.role} "${node.name}"` : node.role
}

const PREVIEW_LIMIT = 5

function collectNamedDescendants(node: ContextNode, limit: number, names: string[] = []): string[] {
  if (names.length >= limit) return names
  if (node.role !== 'group' && node.role !== 'root' && node.name) names.push(node.name)
  for (const child of node.children ?? []) {
    if (names.length >= limit) break
    collectNamedDescendants(child, limit, names)
  }
  return names
}

// A group/dialog node's own label is generic ("group", "dialog \"Untitled dialog\"") - list what's
// actually inside it so a diff reads as "Incident Details hid 9 items: Primary Young Person,
// Title of the incident, ..." instead of just a bare count.
function describePreview(node: ContextNode): string {
  if (node.role !== 'group' && node.role !== 'dialog') return ''
  const names: string[] = []
  for (const child of node.children ?? []) {
    if (names.length >= PREVIEW_LIMIT + 1) break
    collectNamedDescendants(child, PREVIEW_LIMIT + 1, names)
  }
  // A group/dialog's own name is usually borrowed from one of its own heading children
  // (deriveGroupName / dialog naming) - don't repeat that same text back as if it were new content.
  const filtered = node.name ? names.filter((name) => name !== node.name) : names
  if (filtered.length === 0) return ''
  const shown = filtered.slice(0, PREVIEW_LIMIT)
  const remaining = countMeaningfulDescendants(node) - shown.length
  return remaining > 0 ? ` (${shown.join(', ')}, +${remaining} more)` : ` (${shown.join(', ')})`
}

function describeAdded(node: ContextNode, anchor: ContextChangeAnchor | null): string {
  const count = countMeaningfulDescendants(node)
  const items = count === 1 ? 'item' : 'items'
  const preview = describePreview(node)
  if (anchor?.expanded) {
    return `${describeNodeLabel(anchor)} expanded, revealing ${count} new ${items}: ${describeNodeLabel(node)}${preview}`
  }
  if (anchor) {
    return `${describeNodeLabel(anchor)} revealed ${count} new ${items}: ${describeNodeLabel(node)}${preview}`
  }
  return `${count} new ${items} appeared on the page: ${describeNodeLabel(node)}${preview}`
}

function describeRemoved(node: ContextNode, anchor: ContextChangeAnchor | null): string {
  const count = countMeaningfulDescendants(node)
  const items = count === 1 ? 'item' : 'items'
  const preview = describePreview(node)
  if (anchor && anchor.expanded === false) {
    return `${describeNodeLabel(anchor)} collapsed, hiding ${count} ${items}: ${describeNodeLabel(node)}${preview}`
  }
  if (anchor) {
    return `${describeNodeLabel(anchor)} hid ${count} ${items}: ${describeNodeLabel(node)}${preview}`
  }
  return `${count} ${items} disappeared from the page: ${describeNodeLabel(node)}${preview}`
}

// Every field fieldsEqual() checks must have a fragment here, or a change to it (alone, or
// alongside another field) gets silently dropped instead of reported - composes all applicable
// fragments instead of returning on the first match, since e.g. a select trigger's name and its
// expanded state commonly change in the same tick (closing while updating to the picked value).
function describeChanged(before: ContextNode, after: ContextNode): string | null {
  const fragments: string[] = []
  if (!before.expanded && after.expanded) fragments.push('expanded')
  if (before.expanded && !after.expanded) fragments.push('collapsed')
  if (!before.checked && after.checked) fragments.push('checked')
  if (before.checked && !after.checked) fragments.push('unchecked')
  if (!before.selected && after.selected) fragments.push('selected')
  if (before.selected && !after.selected) fragments.push('deselected')
  if (!before.current && after.current) fragments.push('marked as the current page/step')
  if (before.current && !after.current) fragments.push('no longer marked as current')
  if (!before.required && after.required) fragments.push('became required')
  if (before.required && !after.required) fragments.push('no longer required')
  if (!before.disabled && after.disabled) fragments.push('disabled')
  if (before.disabled && !after.disabled) fragments.push('enabled')
  if (before.placeholder !== after.placeholder) {
    fragments.push(after.placeholder ? `placeholder now "${after.placeholder}"` : 'placeholder cleared')
  }
  if (before.name !== after.name) fragments.push(`now shows "${after.name}"`)

  if (fragments.length === 0) return null
  return `${describeNodeLabel(before)} ${fragments.join(', ')}`
}

function fieldsEqual(before: ContextNode, after: ContextNode): boolean {
  return (
    before.name === after.name &&
    !!before.selected === !!after.selected &&
    !!before.current === !!after.current &&
    !!before.expanded === !!after.expanded &&
    !!before.checked === !!after.checked &&
    !!before.required === !!after.required &&
    !!before.disabled === !!after.disabled &&
    before.placeholder === after.placeholder
  )
}

function collectAdditionsOrChanges(
  node: ContextNode,
  anchor: ContextNode | null,
  afterElements: Map<ContextNode, HTMLElement>,
  elementToBeforeNode: Map<HTMLElement, ContextNode>,
  changes: ContextChange[],
) {
  const element = afterElements.get(node)
  const beforeNode = element ? elementToBeforeNode.get(element) : undefined

  if (beforeNode) {
    if (!fieldsEqual(beforeNode, node)) {
      const description = describeChanged(beforeNode, node)
      if (description) {
        changes.push({ kind: 'changed', anchor: toAnchor(anchor), node, previous: beforeNode, descendantCount: 0, description })
      }
    }
    for (const child of node.children ?? []) {
      collectAdditionsOrChanges(child, node, afterElements, elementToBeforeNode, changes)
    }
    return
  }

  const anchorRef = toAnchor(anchor)
  changes.push({
    kind: 'added',
    anchor: anchorRef,
    node,
    descendantCount: countMeaningfulDescendants(node),
    description: describeAdded(node, anchorRef),
  })
}

function collectRemovals(
  node: ContextNode,
  anchor: ContextNode | null,
  beforeElements: Map<ContextNode, HTMLElement>,
  elementToAfterNode: Map<HTMLElement, ContextNode>,
  changes: ContextChange[],
) {
  const element = beforeElements.get(node)
  const afterNode = element ? elementToAfterNode.get(element) : undefined

  if (afterNode) {
    for (const child of node.children ?? []) {
      collectRemovals(child, node, beforeElements, elementToAfterNode, changes)
    }
    return
  }

  const anchorRef = toAnchor(anchor)
  changes.push({
    kind: 'removed',
    anchor: anchorRef,
    node,
    descendantCount: countMeaningfulDescendants(node),
    description: describeRemoved(node, anchorRef),
  })
}

export function diffContextSnapshots(before: ContextSnapshot, after: ContextSnapshot): ContextChange[] {
  const elementToBeforeNode = invertElements(before.elements)
  const elementToAfterNode = invertElements(after.elements)

  const changes: ContextChange[] = []
  collectAdditionsOrChanges(after.tree, null, after.elements, elementToBeforeNode, changes)
  collectRemovals(before.tree, null, before.elements, elementToAfterNode, changes)
  return changes
}
