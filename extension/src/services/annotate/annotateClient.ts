import { listen, notify, sendMessage } from '@/messaging'
import { errorFromCaught, isNonFatalStageError } from '@/lib/backendError'

import {
  BUI_ANNOTATE_ABORT_MESSAGE,
  BUI_ANNOTATE_EVENT_MESSAGE,
  BUI_ANNOTATE_MESSAGE,
} from './protocol'
import type { AnnotateEventMessage, AnnotateMessageRequest } from './protocol'

export function streamAnnotation(
  question: string,
  page: { context: string; reuseCapture: boolean },
  onEvent: (event: AnnotateEventMessage['event'], data: unknown) => void,
  signal: AbortSignal,
) {
  const annotateId = crypto.randomUUID()

  const stop = listen(BUI_ANNOTATE_EVENT_MESSAGE, (message) => {
    if (message.annotateId !== annotateId) return undefined
    onEvent(message.event, message.data)
    if (message.event === 'done') stop()
    if (message.event === 'error' && !isNonFatalStageError(message.data)) stop()
    return undefined
  })

  signal.addEventListener(
    'abort',
    () => {
      stop()
      notify({ type: BUI_ANNOTATE_ABORT_MESSAGE, annotateId })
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
  sendMessage(request).catch((error) => {
    stop()
    onEvent('error', errorFromCaught('extension', error))
  })
}
