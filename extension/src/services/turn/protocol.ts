import type { TurnPayload } from '@/types/api/models.generated'

import type { TurnEvent } from './turnEvents'

export const BUI_TURN_MESSAGE = 'bui/turn-message'
export const BUI_TURN_EVENT_MESSAGE = 'bui/turn-event-message'
export const BUI_TURN_ABORT_MESSAGE = 'bui/turn-abort-message'

export type TurnAbortMessageRequest = {
  type: typeof BUI_TURN_ABORT_MESSAGE
}

export type TurnMessageRequest = {
  type: typeof BUI_TURN_MESSAGE
  turnId: string
  payload: TurnPayload
  audio?: string
  contentType?: string
}

export type TurnEventMessage = {
  type: typeof BUI_TURN_EVENT_MESSAGE
  turnId: string
} & TurnEvent
