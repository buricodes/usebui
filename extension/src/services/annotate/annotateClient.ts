import { describeException, isNonFatalStageError, makeBackendError } from '@/lib/backendError'

import {
  BUI_ANNOTATE_ABORT_MESSAGE,
  BUI_ANNOTATE_EVENT_MESSAGE,
  BUI_ANNOTATE_MESSAGE,
} from './protocol'
import type { AnnotateAbortRequest, AnnotateEventMessage, AnnotateMessageRequest } from './protocol'

export function streamAnnotation(
  question: string,
  page: { context: string; reuseCapture: boolean },
  onEvent: (event: AnnotateEventMessage['event'], data: unknown) => void,
  signal: AbortSignal,
) {
  const annotateId = crypto.randomUUID()

  function listener(message: AnnotateEventMessage) {
    if (message?.type !== BUI_ANNOTATE_EVENT_MESSAGE || message.annotateId !== annotateId) return
    onEvent(message.event, message.data)
    if (message.event === 'done') stop()
    if (message.event === 'error' && !isNonFatalStageError(message.data)) stop()
  }

  function stop() {
    chrome.runtime.onMessage.removeListener(listener)
  }

  chrome.runtime.onMessage.addListener(listener)
  signal.addEventListener(
    'abort',
    () => {
      stop()
      const abort: AnnotateAbortRequest = { type: BUI_ANNOTATE_ABORT_MESSAGE, annotateId }
      chrome.runtime.sendMessage(abort).catch(() => {})
    },
    { once: true },
  )

  const request: AnnotateMessageRequest = {
    type: BUI_ANNOTATE_MESSAGE,
    annotateId,
    question,
    context: page.context,
    reuseCapture: page.reuseCapture,
    viewport: {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      devicePixelRatio: window.devicePixelRatio,
    },
  }
  chrome.runtime.sendMessage(request).catch((error) => {
    stop()
    onEvent('error', makeBackendError('extension', { detail: describeException(error) }))
  })
}
