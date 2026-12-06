import type { PanelPayload } from '@/types/api/models.generated'

import type { PanelEvent } from './panelEvents'

export const BUI_PANEL_MESSAGE = 'bui/panel-message'
export const BUI_PANEL_EVENT_MESSAGE = 'bui/panel-event-message'
export const BUI_PANEL_ABORT_MESSAGE = 'bui/panel-abort-message'

export type PanelMessageRequest = {
  type: typeof BUI_PANEL_MESSAGE
  panelId: string
  payload: PanelPayload
}

export type PanelAbortRequest = {
  type: typeof BUI_PANEL_ABORT_MESSAGE
  panelId: string
}

export type PanelEventMessage = {
  type: typeof BUI_PANEL_EVENT_MESSAGE
  panelId: string
} & PanelEvent
