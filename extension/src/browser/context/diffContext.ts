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

function describePreview(node: ContextNode): string {
  if (node.role !== 'group' && node.role !== 'dialog') return ''
  const names: string[] = []
  for (const child of node.children ?? []) {
    if (names.length >= PREVIEW_LIMIT + 1) break
    collectNamedDescendants(child, PREVIEW_LIMIT + 1, names)
  }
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
    fragments.push(
      after.placeholder ? `placeholder now "${after.placeholder}"` : 'placeholder cleared',
    )
  }
  if (before.value !== after.value) {
    fragments.push(after.value ? `value now "${after.value}"` : 'value cleared')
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
    before.placeholder === after.placeholder &&
    before.value === after.value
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
        changes.push({
          kind: 'changed',
          anchor: toAnchor(anchor),
          node,
          previous: beforeNode,
          descendantCount: 0,
          description,
        })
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

export function diffContextSnapshots(
  before: ContextSnapshot,
  after: ContextSnapshot,
): ContextChange[] {
  const elementToBeforeNode = invertElements(before.elements)
  const elementToAfterNode = invertElements(after.elements)

  const changes: ContextChange[] = []
  collectAdditionsOrChanges(after.tree, null, after.elements, elementToBeforeNode, changes)
  collectRemovals(before.tree, null, before.elements, elementToAfterNode, changes)
  return changes
}

const MODEL_PREVIEW_LIMIT = 15
const MODEL_MAX_LINES = 20
const MODEL_MAX_LINE_CHARS = 300
const POPUP_LEAF_ROLES = new Set(['option', 'menuitem'])

function withRef(node: ContextNode): string {
  const label = describeNodeLabel(node)
  return node.ref ? `${label} (${node.ref})` : label
}

function describeContainerForModel(node: ContextNode): string {
  if (node.role !== 'group' && node.role !== 'dialog' && node.role !== 'root') return withRef(node)
  const names = collectNamedDescendants(node, MODEL_PREVIEW_LIMIT + 1).filter(
    (name) => name !== node.name,
  )
  const shown = names.slice(0, MODEL_PREVIEW_LIMIT)
  const remaining = countMeaningfulDescendants(node) - shown.length
  const list =
    shown.length > 0 ? `: ${shown.join(', ')}${remaining > 0 ? `, +${remaining} more` : ''}` : ''
  return `${describeNodeLabel(node)}${list}`
}

function describeAnchorForModel(anchor: ContextChangeAnchor | null): string {
  return anchor ? ` under ${describeNodeLabel(anchor)}` : ''
}

function describeChangeForModel(change: ContextChange): string {
  const line =
    change.kind === 'changed'
      ? `changed: ${change.description}${change.node.ref ? ` (${change.node.ref})` : ''}`
      : `${change.kind}${describeAnchorForModel(change.anchor)}: ${describeContainerForModel(change.node)}`
  return line.length > MODEL_MAX_LINE_CHARS ? `${line.slice(0, MODEL_MAX_LINE_CHARS - 1)}…` : line
}

const KIND_ORDER: Record<ContextChangeKind, number> = { changed: 0, added: 1, removed: 2 }

export function formatChangesForModel(changes: ContextChange[]): string[] {
  const ordered = [...changes].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
  const lines = ordered.slice(0, MODEL_MAX_LINES).map(describeChangeForModel)
  const extra = ordered.length - lines.length
  if (extra > 0) lines.push(`+${extra} other changes elsewhere on the page`)
  return lines
}

function collectRefs(node: ContextNode, refs: string[] = []): string[] {
  if (node.ref) refs.push(node.ref)
  for (const child of node.children ?? []) collectRefs(child, refs)
  return refs
}

function countPopupLeaves(node: ContextNode): number {
  let count = POPUP_LEAF_ROLES.has(node.role) ? 1 : 0
  for (const child of node.children ?? []) count += countPopupLeaves(child)
  return count
}

export function findFocusRefs(changes: ContextChange[]): string[] {
  const refs: string[] = []
  for (const change of changes) {
    if (change.kind !== 'added') continue
    const isPopup = change.node.role === 'dialog' || countPopupLeaves(change.node) >= 2
    if (isPopup) refs.push(...collectRefs(change.node))
  }
  return refs.length >= 2 ? Array.from(new Set(refs)) : []
}
