import type { ContextNode } from '@/types/browserContext'

import type { PageAudit } from './pageAudit'

export const BUI_CAPTURE_PAGE_MESSAGE = 'bui/capture-page'

export const CAPTURE_STAMPS = {
  value: 'data-bui-value',
  checked: 'data-bui-checked',
  scroll: 'data-bui-scroll',
} as const

export type CaptureMeta = {
  name: string
  url: string
  title: string
  capturedAt: string
  viewport: { width: number; height: number; devicePixelRatio: number }
  scroll: { x: number; y: number }
}

export type CapturePageRequest = {
  type: typeof BUI_CAPTURE_PAGE_MESSAGE
  meta: CaptureMeta
  liveMap: ContextNode
  liveAudit: PageAudit
}

export type CapturePageResponse = { ok: true; folder: string } | { ok: false; error: string }
