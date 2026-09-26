import type { CaptureMetadata } from '@/types/annotation'

export const BUI_ANNOTATE_MESSAGE = 'bui/annotate-message'
export const BUI_ANNOTATE_EVENT_MESSAGE = 'bui/annotate-event-message'
export const BUI_ANNOTATE_ABORT_MESSAGE = 'bui/annotate-abort-message'

export type AnnotateViewport = Omit<CaptureMetadata, 'imageWidth' | 'imageHeight' | 'luminance'>

export type AnnotateMessageRequest = {
  type: typeof BUI_ANNOTATE_MESSAGE
  annotateId: string
  question: string
  viewport: AnnotateViewport
  context: string
  reuseCapture: boolean
}

export type AnnotateAbortRequest = {
  type: typeof BUI_ANNOTATE_ABORT_MESSAGE
  annotateId: string
}

export type AnnotateEventMessage = {
  type: typeof BUI_ANNOTATE_EVENT_MESSAGE
  annotateId: string
  event: 'capture' | 'step' | 'done' | 'error'
  data: unknown
}
