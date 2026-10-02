export const BUI_TURN_MESSAGE = 'bui/turn-message'
export const BUI_TURN_EVENT_MESSAGE = 'bui/turn-event-message'

export type TurnMessageRequest = {
  type: typeof BUI_TURN_MESSAGE
  turnId: string
  audio?: string
  contentType?: string
  sttProvider?: string
  transcript?: string
  clientSttMs?: string
  context: string
  lastInteraction?: string
  plan?: string
  gestureCandidates?: string
  historySummary?: string
  recentTurns?: string
  pendingReply?: string
  pageChanges?: string
  journey?: string
  proactive?: 'true'
  pendingJobId?: string
}

export type TurnEventMessage = {
  type: typeof BUI_TURN_EVENT_MESSAGE
  turnId: string
  event: string
  data: unknown
}
