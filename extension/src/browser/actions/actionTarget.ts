import { visibleStandIn } from '@/browser/actions/reveal'
import { resolveByRef } from '@/browser/context'
import { toRef } from '@/browser/context/domTree'
import { isPanelUiTarget, panelUiElement } from '@/workspace/panelPartElement'

const REF_TARGET_PATTERN = /^#?\d+$/

export function resolveTarget(target: string): HTMLElement | null {
  const trimmed = target.trim()
  if (isPanelUiTarget(trimmed)) return panelUiElement(trimmed)
  return REF_TARGET_PATTERN.test(trimmed) ? resolveByRef(toRef(trimmed)) : null
}

export function resolveActionTarget(target: string): HTMLElement | null {
  const element = resolveTarget(target)
  return element ? visibleStandIn(element) : null
}
