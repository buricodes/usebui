import type { ContextNode } from '@/types/browserContext'

import { truncate } from '@/lib/text'

import { flattenTree } from './domTree'
import type { ContextSnapshot } from './domTree'

type ContextChangeKind = 'added' | 'removed' | 'changed'

type ContextChangeAnchor = {
  role: string
  name?: string
  expanded?: boolean
}

export type ContextChange = {
  kind: ContextChangeKind
  anchor: ContextChangeAnchor | null
  node: ContextNode
  previous?: ContextNode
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

export function describeNodeLabel(node: ContextChangeAnchor | ContextNode): string {
  return node.name ? `${node.role} "${node.name}"` : node.role
}

function collectNamedDescendants(node: ContextNode, limit: number, names: string[] = []): string[] {
  if (names.length >= limit) return names
  if (node.role !== 'group' && node.role !== 'root' && node.name) names.push(node.name)
  for (const child of node.children ?? []) {
    if (names.length >= limit) break
    collectNamedDescendants(child, limit, names)
  }
  return names
}

function previewNames(node: ContextNode, limit: number): { shown: string[]; remaining: number } {
  const names: string[] = []
  for (const child of node.children ?? []) {
    if (names.length >= limit + 1) break
    collectNamedDescendants(child, limit + 1, names)
  }
  const shown = names.filter((name) => name !== node.name).slice(0, limit)
  return { shown, remaining: countMeaningfulDescendants(node) - shown.length }
}

function transition(
  label: string,
  before: string | undefined,
  after: string | undefined,
  withPrevious: boolean,
): string {
  if (withPrevious && before)
    return after ? `${label} "${before}" to "${after}"` : `${label} "${before}" cleared`
  return after ? `${label} now "${after}"` : `${label} cleared`
}

export function describeChanged(
  before: ContextNode,
  after: ContextNode,
  withPrevious = false,
): string | null {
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
  if (!before.pressed && after.pressed) fragments.push('pressed')
  if (before.pressed && !after.pressed) fragments.push('no longer pressed')
  if (!before.disabled && after.disabled) fragments.push('disabled')
  if (before.disabled && !after.disabled) fragments.push('enabled')
  if (before.placeholder !== after.placeholder) {
    fragments.push(transition('placeholder', before.placeholder, after.placeholder, withPrevious))
  }
  if (before.value !== after.value) {
    fragments.push(transition('value', before.value, after.value, withPrevious))
  }
  if (before.name !== after.name) fragments.push(`now shows "${after.name}"`)

  if (fragments.length === 0) return null
  return `${describeNodeLabel(before)} ${fragments.join(', ')}`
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
    if (describeChanged(beforeNode, node)) {
      changes.push({ kind: 'changed', anchor: toAnchor(anchor), node, previous: beforeNode })
    }
    for (const child of node.children ?? []) {
      collectAdditionsOrChanges(child, node, afterElements, elementToBeforeNode, changes)
    }
    return
  }

  changes.push({ kind: 'added', anchor: toAnchor(anchor), node })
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

  changes.push({ kind: 'removed', anchor: toAnchor(anchor), node })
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
  const { shown, remaining } = previewNames(node, MODEL_PREVIEW_LIMIT)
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
      ? `changed: ${change.previous ? describeChanged(change.previous, change.node) : describeNodeLabel(change.node)}${change.node.ref ? ` (${change.node.ref})` : ''}`
      : `${change.kind}${describeAnchorForModel(change.anchor)}: ${describeContainerForModel(change.node)}`
  return line.length > MODEL_MAX_LINE_CHARS ? truncate(line, MODEL_MAX_LINE_CHARS - 1) : line
}

const KIND_ORDER: Record<ContextChangeKind, number> = { changed: 0, added: 1, removed: 2 }

export function formatChangesForModel(changes: ContextChange[]): string[] {
  const ordered = [...changes].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
  const lines = ordered.slice(0, MODEL_MAX_LINES).map(describeChangeForModel)
  const extra = ordered.length - lines.length
  if (extra > 0) lines.push(`+${extra} other changes elsewhere on the page`)
  return lines
}

function collectRefs(node: ContextNode): string[] {
  return flattenTree(node).flatMap((child) => (child.ref ? [child.ref] : []))
}

function countPopupLeaves(node: ContextNode): number {
  let count = POPUP_LEAF_ROLES.has(node.role) ? 1 : 0
  for (const child of node.children ?? []) count += countPopupLeaves(child)
  return count
}

export function findFocusRefs(changes: ContextChange[], openedByAction = false): string[] {
  const refs: string[] = []
  for (const change of changes) {
    if (change.kind !== 'added') continue
    const added = collectRefs(change.node)
    const isPopup =
      change.node.role === 'dialog' ||
      countPopupLeaves(change.node) >= 2 ||
      (openedByAction && added.length >= 2)
    if (isPopup) refs.push(...added)
  }
  return refs.length >= 2 ? Array.from(new Set(refs)) : []
}
