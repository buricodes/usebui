import { findFocusRefs } from '@/browser/context/diffContext'
import type { ContextChange } from '@/browser/context/diffContext'
import { flattenTree } from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import { isVisible } from '@/browser/dom'
import type { ContextNode } from '@/types/browserContext'

const MIN_SCOPE_REFS = 2
const MIN_LAYER_REFS = 3
const LAYER_POSITIONS = new Set(['absolute', 'fixed'])

function refElements(node: ContextNode, snapshot: ContextSnapshot): HTMLElement[] {
  return flattenTree(node).flatMap((child) => {
    const element = child.ref ? snapshot.elements.get(child) : undefined
    return element ? [element] : []
  })
}

function commonAncestor(elements: HTMLElement[]): HTMLElement | null {
  let ancestor: HTMLElement | null = elements[0] ?? null
  while (ancestor && !elements.every((element) => ancestor!.contains(element))) {
    ancestor = ancestor.parentElement
  }
  return ancestor
}

function outermostLayer(element: HTMLElement, root: HTMLElement): HTMLElement | null {
  let layer: HTMLElement | null = null
  for (let current: HTMLElement | null = element; current; current = current.parentElement) {
    if (LAYER_POSITIONS.has(getComputedStyle(current).position)) layer = current
    if (current === root) break
  }
  return layer
}

function floatingLayer(elements: HTMLElement[], root: HTMLElement): HTMLElement | null {
  const counts = new Map<HTMLElement, number>()
  for (const element of elements) {
    const layer = outermostLayer(element, root)
    if (layer) counts.set(layer, (counts.get(layer) ?? 0) + 1)
  }
  let best: HTMLElement | null = null
  let bestCount = MIN_LAYER_REFS - 1
  for (const [layer, count] of counts) {
    if (count > bestCount) {
      best = layer
      bestCount = count
    }
  }
  return bestCount * 2 >= elements.length ? best : null
}

function openedLayer(
  change: ContextChange,
  after: ContextSnapshot,
  openedByAction: boolean,
): HTMLElement | null {
  const elements = refElements(change.node, after)
  if (elements.length < MIN_SCOPE_REFS) return null
  const root = after.elements.get(change.node) ?? commonAncestor(elements)
  if (!root) return null
  if (findFocusRefs([change], openedByAction).length > 0) return root
  return floatingLayer(elements, root)
}

function isOpen(layer: HTMLElement): boolean {
  return layer.isConnected && isVisible(layer)
}

type Scope = { layer: HTMLElement; opener: HTMLElement | null }

export class FocusScopes {
  private scopes: Scope[] = []
  private url = window.location.href

  update(
    changes: ContextChange[],
    after: ContextSnapshot,
    openedByAction: boolean,
    opener: HTMLElement | null,
  ) {
    if (window.location.href !== this.url) {
      this.scopes = []
      this.url = window.location.href
    }
    this.scopes = this.scopes.filter((scope) => isOpen(scope.layer))
    for (const change of changes) {
      if (change.kind !== 'added') continue
      const layer = openedLayer(change, after, openedByAction)
      if (layer && !this.scopes.some((scope) => scope.layer === layer)) {
        this.scopes.push({ layer, opener })
      }
    }
  }

  clear() {
    this.scopes = []
  }

  top(): Scope | null {
    const scope = this.scopes.at(-1)
    return scope && isOpen(scope.layer) ? scope : null
  }

  release(): HTMLElement | null {
    const left = this.scopes.pop()
    if (!left || !isOpen(left.layer) || !left.opener?.isConnected) return null
    return left.layer.contains(left.opener) ? null : left.opener
  }

  refs(snapshot: () => ContextSnapshot): string[] {
    const layer = this.scopes.at(-1)?.layer
    if (!layer || !isOpen(layer)) return []
    const refs: string[] = []
    for (const [node, element] of snapshot().elements) {
      if (node.ref && layer.contains(element)) refs.push(node.ref)
    }
    return refs.length >= MIN_SCOPE_REFS ? refs : []
  }
}
