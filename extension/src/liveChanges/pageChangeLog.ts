import { describeChanged, describeNodeLabel } from '@/browser/context/diffContext'
import { flattenTree } from '@/browser/context/domTree'
import type { ContextChange } from '@/browser/context/diffContext'
import type { ContextNode } from '@/types/browserContext'

const TRANSIENT_MS = 1500
const MAX_CONTENT_NODES = 120

export type PageChangeEntry = {
  atMs: number
  change: ContextChange
  element?: HTMLElement
  stillOnPage?: boolean
}

export type PageChange = {
  atMs: number
  line: string
  content?: ContextNode
}

function copyContent(node: ContextNode, budget: { left: number }): ContextNode | null {
  if (budget.left <= 0) return null
  budget.left--
  const { children, ...rest } = node
  delete rest.ref
  const kept: ContextNode[] = []
  for (const child of children ?? []) {
    const copy = copyContent(child, budget)
    if (!copy) break
    kept.push(copy)
  }
  return kept.length > 0 ? { ...rest, children: kept } : rest
}

export function contentOf(
  node: ContextNode,
  maxNodes = MAX_CONTENT_NODES,
): ContextNode | undefined {
  if (!node.children?.length) return undefined
  const budget = { left: maxNodes }
  const content = copyContent(node, budget) ?? undefined
  if (content && budget.left <= 0) {
    content.children = [
      ...(content.children ?? []),
      { role: 'statictext', name: '(more items not shown)' },
    ]
  }
  return content
}

function describeEntry({ atMs, change }: PageChangeEntry): PageChange | null {
  const label = describeNodeLabel(change.node)
  const under = change.anchor ? ` under ${describeNodeLabel(change.anchor)}` : ''
  if (change.kind === 'changed') {
    const description = change.previous && describeChanged(change.previous, change.node, true)
    return description ? { atMs, line: `changed: ${description}` } : null
  }
  if (change.kind === 'removed') {
    const verb = change.node.children?.length ? 'closed' : 'disappeared'
    return { atMs, line: `${verb}: ${label}${under}` }
  }
  const content = contentOf(change.node)
  return { atMs, line: `${content ? 'opened' : 'appeared'}: ${label}${under}`, content }
}

function isTransient(
  opened: PageChangeEntry,
  closed: PageChangeEntry,
  interactions: number[],
): boolean {
  if (closed.atMs - opened.atMs >= TRANSIENT_MS) return false
  return !interactions.some((at) => at > opened.atMs && at <= closed.atMs)
}

function dropTransient(entries: PageChangeEntry[], interactions: number[]): PageChangeEntry[] {
  const dropped = new Set<PageChangeEntry>()
  entries.forEach((closed, index) => {
    if (closed.change.kind !== 'removed' || !closed.element) return
    const opened = entries
      .slice(0, index)
      .reverse()
      .find((entry) => entry.change.kind === 'added' && entry.element === closed.element)
    if (opened && !dropped.has(opened) && isTransient(opened, closed, interactions)) {
      dropped.add(opened)
      dropped.add(closed)
    }
  })
  return entries.filter((entry) => !dropped.has(entry))
}

function opensDialog(entry: PageChangeEntry): boolean {
  return (
    entry.change.kind === 'added' &&
    flattenTree(entry.change.node).some((node) => node.role === 'dialog')
  )
}

function dropHiddenByModal(entries: PageChangeEntry[]): PageChangeEntry[] {
  const modalMoments = new Set(entries.filter(opensDialog).map((entry) => entry.atMs))
  const hidden = new Set<HTMLElement>()
  return entries.filter((entry) => {
    const { element } = entry
    if (!element) return true
    if (entry.change.kind === 'removed' && entry.stillOnPage && modalMoments.has(entry.atMs)) {
      hidden.add(element)
      return false
    }
    return !(entry.change.kind === 'added' && hidden.delete(element))
  })
}

function mergeEdits(entries: PageChangeEntry[]): PageChangeEntry[] {
  const merged: PageChangeEntry[] = []
  const lastByElement = new Map<HTMLElement, PageChangeEntry>()
  for (const entry of entries) {
    const element = entry.element
    const last = element ? lastByElement.get(element) : undefined
    if (entry.change.kind === 'changed' && last?.change.kind === 'changed') {
      const combined = {
        ...entry,
        change: { ...entry.change, previous: last.change.previous },
      }
      merged.splice(merged.indexOf(last), 1)
      merged.push(combined)
      lastByElement.set(element!, combined)
      continue
    }
    merged.push(entry)
    if (element) lastByElement.set(element, entry)
  }
  return merged
}

export function toPageChanges(entries: PageChangeEntry[], interactions: number[]): PageChange[] {
  return mergeEdits(dropTransient(dropHiddenByModal(entries), interactions)).flatMap(
    (entry) => describeEntry(entry) ?? [],
  )
}
