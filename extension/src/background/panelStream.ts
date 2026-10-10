import { iterateSseEvents } from '@/background/backend/sseStream'
import { listen, notifyTab } from '@/messaging'
import { makeBackendError } from '@/lib/backendError'
import {
  BUI_PANEL_ABORT_MESSAGE,
  BUI_PANEL_EVENT_MESSAGE,
  BUI_PANEL_MESSAGE,
} from '@/services/panel'
import type { PanelEvent, PanelMessageRequest } from '@/services/panel'
import { parsePanelStreamEvent } from '@/services/panel/panelEvents'

import { backendResponse } from './backendFetch'
import { streamRelays } from './streamRelays'

const streams = streamRelays()

async function relayPanel(
  message: PanelMessageRequest,
  relay: (event: PanelEvent) => void,
  signal: AbortSignal,
) {
  const result = await backendResponse('/api/v1/panel', { json: message.payload, signal })
  if (!result.ok) {
    if (result.error.reason !== 'cancelled') relay({ event: 'error', data: result.error })
    return
  }
  const body = result.data.body
  if (!body) {
    relay({ event: 'error', data: makeBackendError('internal', { detail: 'empty panel stream' }) })
    return
  }

  let finished = false
  for await (const { event, data } of iterateSseEvents(body)) {
    const parsed = parsePanelStreamEvent(event, data)
    if (!parsed) continue
    relay(parsed)
    if (STREAM_ENDS.has(parsed.event)) finished = true
  }
  if (!finished && !signal.aborted) {
    relay({
      event: 'error',
      data: makeBackendError('network', { detail: 'panel stream ended early' }),
    })
  }
}

const STREAM_ENDS = new Set(['done', 'error', 'read'])

export function registerPanelHandler() {
  chrome.tabs.onRemoved.addListener(streams.abortTab)

  listen(BUI_PANEL_ABORT_MESSAGE, (message) => {
    streams.abort(message.panelId)
    return undefined
  })

  listen(BUI_PANEL_MESSAGE, (message, sender) => {
    const tabId = sender.tab?.id
    if (tabId === undefined) return false

    const relay = (event: PanelEvent) => {
      notifyTab(tabId, { type: BUI_PANEL_EVENT_MESSAGE, panelId: message.panelId, ...event })
    }
    streams.run(
      message.panelId,
      tabId,
      (signal) => relayPanel(message, relay, signal),
      (data) => relay({ event: 'error', data }),
    )
    return true
  })
}
