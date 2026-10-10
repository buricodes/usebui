import { listen, notify, sendMessage } from '@/messaging'
import { errorFromCaught } from '@/lib/backendError'
import type { PanelPayload } from '@/types/api/models.generated'

import type { PanelEvent } from './panelEvents'
import { BUI_PANEL_ABORT_MESSAGE, BUI_PANEL_EVENT_MESSAGE, BUI_PANEL_MESSAGE } from './protocol'

const FINAL_EVENTS = new Set<PanelEvent['event']>(['done', 'error', 'read'])

export function streamPanel(
  payload: PanelPayload,
  onEvent: (event: PanelEvent) => void,
  signal: AbortSignal,
) {
  const panelId = crypto.randomUUID()

  const stop = listen(BUI_PANEL_EVENT_MESSAGE, (message) => {
    if (message.panelId !== panelId) return undefined
    onEvent(message)
    if (FINAL_EVENTS.has(message.event)) stop()
    return undefined
  })

  signal.addEventListener(
    'abort',
    () => {
      stop()
      notify({ type: BUI_PANEL_ABORT_MESSAGE, panelId })
    },
    { once: true },
  )

  sendMessage({ type: BUI_PANEL_MESSAGE, panelId, payload }).catch((error) => {
    stop()
    onEvent({ event: 'error', data: errorFromCaught('extension', error) })
  })
}
