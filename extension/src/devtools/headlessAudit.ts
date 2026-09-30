import { collectPrimaryContent } from '@/browser/context/collectors/primaryContentCollector'
import { buildContextSnapshot } from '@/browser/context/domTree'
import type { ContextNode } from '@/types/browserContext'

import { CAPTURE_STAMPS } from './captureProtocol'
import { runDetailedPageAudit } from './pageAudit'
import type { PageAudit } from './pageAudit'

export type HeadlessAuditResult = {
  map: ContextNode
  primaryContent?: string
  audit: PageAudit
}

declare global {
  interface Window {
    __buiPageAudit?: () => HeadlessAuditResult
  }
}

function restoreStamps() {
  for (const element of document.querySelectorAll<HTMLElement>(`[${CAPTURE_STAMPS.value}]`)) {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      element.value = element.getAttribute(CAPTURE_STAMPS.value) ?? ''
    }
  }
  for (const element of document.querySelectorAll<HTMLElement>(`[${CAPTURE_STAMPS.checked}]`)) {
    if (element instanceof HTMLInputElement) {
      element.checked = element.getAttribute(CAPTURE_STAMPS.checked) === 'true'
    }
  }
  for (const element of document.querySelectorAll<HTMLElement>(`[${CAPTURE_STAMPS.scroll}]`)) {
    const [top, left] = (element.getAttribute(CAPTURE_STAMPS.scroll) ?? '0,0')
      .split(',')
      .map(Number)
    element.scrollTop = top ?? 0
    element.scrollLeft = left ?? 0
  }
}

window.__buiPageAudit = () => {
  restoreStamps()
  const sent = buildContextSnapshot()
  return {
    map: sent.tree,
    primaryContent: collectPrimaryContent(),
    audit: runDetailedPageAudit(sent, buildContextSnapshot({ capLeaves: false })).audit,
  }
}
