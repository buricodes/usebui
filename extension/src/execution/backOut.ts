import { refForElement } from '@/browser/context/domTree'
import { isVisible } from '@/browser/dom'
import type { DecideResult } from '@/services/decide'

const OPEN_LAYER_SELECTOR = 'dialog[open], [aria-modal="true"], [role="alertdialog"], [role="menu"]'

export function isLayerOpen(layer: HTMLElement): boolean {
  return layer.isConnected && isVisible(layer)
}

export function openLayerOnPage(): HTMLElement | null {
  const layers = [...document.querySelectorAll<HTMLElement>(OPEN_LAYER_SELECTOR)]
  return layers.reverse().find(isLayerOpen) ?? null
}

function keyTarget(layer: HTMLElement | null): HTMLElement {
  const active = document.activeElement
  const focused = active instanceof HTMLElement && active !== document.body ? active : null
  if (layer && focused && layer.contains(focused)) return focused
  return layer ?? focused ?? document.body
}

export function wantsBackOut(decision: DecideResult): boolean {
  if (decision.source !== 'navigator') return false
  return decision.action === 'back' || (decision.action === 'press' && !decision.target)
}

export type BackOut = { decision: DecideResult; layer: HTMLElement | null }

export function backOutDecision(decision: DecideResult, layer: HTMLElement | null): BackOut {
  if (decision.action === 'back' && !layer) return { decision, layer: null }
  const key = decision.action === 'press' && decision.key ? decision.key : 'Escape'
  const target = refForElement(keyTarget(layer))
  return { decision: { ...decision, action: 'press', key, target }, layer }
}
