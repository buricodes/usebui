import { sendMessage } from '@/messaging'
import { isNativeCheckable, isSecretField } from '@/browser/dom'
import { buildContextSnapshot } from '@/browser/context/domTree'

import { BUI_CAPTURE_PAGE_MESSAGE, CAPTURE_STAMPS } from './captureProtocol'
import type { CapturePageRequest, CapturePageResponse } from './captureProtocol'
import { runDetailedPageAudit } from './pageAudit'

function stampPage(): () => void {
  const stamped: HTMLElement[] = []
  for (const element of document.body.querySelectorAll<HTMLElement>('*')) {
    if (
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
      element.value &&
      !isSecretField(element)
    ) {
      element.setAttribute(CAPTURE_STAMPS.value, element.value)
    }
    if (isNativeCheckable(element)) {
      element.setAttribute(CAPTURE_STAMPS.checked, String(element.checked))
    }
    if (element.scrollTop || element.scrollLeft) {
      element.setAttribute(CAPTURE_STAMPS.scroll, `${element.scrollTop},${element.scrollLeft}`)
    }
    stamped.push(element)
  }
  return () => {
    for (const element of stamped) {
      for (const attribute of Object.values(CAPTURE_STAMPS)) element.removeAttribute(attribute)
    }
  }
}

function toCaptureName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

export function suggestCaptureName(): string {
  return toCaptureName(`${location.hostname.replace(/^www\./, '')} ${document.title}`)
}

export async function capturePage(rawName: string): Promise<CapturePageResponse> {
  const name = toCaptureName(rawName)
  if (!name) return { ok: false, error: 'empty name' }
  const sent = buildContextSnapshot()
  const request: CapturePageRequest = {
    type: BUI_CAPTURE_PAGE_MESSAGE,
    meta: {
      name,
      url: location.href,
      title: document.title,
      capturedAt: new Date().toISOString(),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio,
      },
      scroll: { x: window.scrollX, y: window.scrollY },
    },
    liveMap: sent.tree,
    liveAudit: runDetailedPageAudit(sent, buildContextSnapshot({ capLeaves: false })).audit,
  }
  const unstamp = stampPage()
  try {
    return (await sendMessage(request)) ?? { ok: false, error: 'no response from background' }
  } finally {
    unstamp()
  }
}
