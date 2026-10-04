import type { BrowserContext } from '@/types/browserContext'
import { listen, notify, sendMessage } from '@/messaging'
import { errorFromCaught, isNonFatalStageError } from '@/lib/backendError'

import type { AnnotateEvent } from './annotateEvents'
import {
  BUI_ANNOTATE_ABORT_MESSAGE,
  BUI_ANNOTATE_EVENT_MESSAGE,
  BUI_ANNOTATE_MESSAGE,
} from './protocol'
import type { AnnotateMessageRequest } from './protocol'

export function streamAnnotation(
  question: string,
  page: { context: BrowserContext; reuseCapture: boolean },
  onEvent: (event: AnnotateEvent) => void,
  signal: AbortSignal,
) {
  const annotateId = crypto.randomUUID()

  const stop = listen(BUI_ANNOTATE_EVENT_MESSAGE, (message) => {
    if (message.annotateId !== annotateId) return undefined
    onEvent(message)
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
    onEvent({ event: 'error', data: errorFromCaught('extension', error) })
  })
}
