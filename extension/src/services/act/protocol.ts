import type { BackendError } from '@/lib/backendError'
import type { TaskCard } from '@/execution/fast/taskCards'
import type {
  ActStep,
  BrowserContext,
  ConversationTurn,
  Device,
  Gesture,
  SpokenActivity,
} from '@/types/api/models.generated'

export const BUI_ACT_START_MESSAGE = 'bui/act-start'
export const BUI_ACT_ABORT_MESSAGE = 'bui/act-abort'
export const BUI_ACT_EVENT_MESSAGE = 'bui/act-event'
export const BUI_ACT_CAPTURE_MESSAGE = 'bui/act-capture'
export const BUI_ACT_STEP_MESSAGE = 'bui/act-step'
export const BUI_ACT_READY_MESSAGE = 'bui/act-ready'
export const BUI_ACT_HIDE_MESSAGE = 'bui/act-hide'
export const BUI_ACT_SHOW_MESSAGE = 'bui/act-show'
export const BUI_ACT_PAUSE_MESSAGE = 'bui/act-pause'
export const BUI_ACT_TARGET_CLICK_MESSAGE = 'bui/act-target-click'
export const BUI_ACT_CARDS_MESSAGE = 'bui/act-cards'
export const BUI_ACT_CARDS_REQUEST_MESSAGE = 'bui/act-cards-request'
export const BUI_ACT_CARD_ACTION_MESSAGE = 'bui/act-card-action'

export type ActStartRequest = {
  type: typeof BUI_ACT_START_MESSAGE
  transcript: string
  recentTurns?: ConversationTurn[]
  gestures?: Gesture[]
  activity?: SpokenActivity
  device?: Device
}

export type ActAbortRequest = { type: typeof BUI_ACT_ABORT_MESSAGE }

export type ActPhase = 'running' | 'waiting'

export type ActEnding = 'done' | 'handoff' | 'aborted' | 'failed' | 'capped'

export type ActTaskEnd = {
  ending: ActEnding
  transcript: string
  handoff?: string
  spoken: string[]
  error?: BackendError
}

export type ActTabEvent =
  | { event: 'round' }
  | { event: 'speaking'; on: boolean; key: string; durationMs?: number }
  | { event: 'caption'; text: string; seconds: number }
  | { event: 'phase'; phase: ActPhase }
  | { event: 'clear-target' }
  | ({ event: 'ended' } & ActTaskEnd)

export type ActEventMessage = { type: typeof BUI_ACT_EVENT_MESSAGE } & ActTabEvent

export type ActCaptureRequest = {
  type: typeof BUI_ACT_CAPTURE_MESSAGE
  previousUrl?: string
  settle: boolean
  awaitChange?: boolean
}

export type ActCapture = {
  context: BrowserContext
  lastResult: string
  settleMs: number
  image?: string
}

export type ShotSize = { width: number; height: number }

export type ActStepRequest = {
  type: typeof BUI_ACT_STEP_MESSAGE
  step: ActStep
  trusted: boolean
  quiet?: boolean
  shot?: ShotSize
}

export type ActReadyRequest = { type: typeof BUI_ACT_READY_MESSAGE }

export type ActHideRequest = { type: typeof BUI_ACT_HIDE_MESSAGE }

export type ActShowRequest = { type: typeof BUI_ACT_SHOW_MESSAGE }

export type ActPauseRequest = { type: typeof BUI_ACT_PAUSE_MESSAGE; reason: 'hush' | 'takeover' }

export type ActTargetClickRequest = { type: typeof BUI_ACT_TARGET_CLICK_MESSAGE; hit: boolean }

export type ActCardsMessage = { type: typeof BUI_ACT_CARDS_MESSAGE; cards: TaskCard[] }

export type ActCardsRequest = { type: typeof BUI_ACT_CARDS_REQUEST_MESSAGE }

export type CardAction = 'stop' | 'show' | 'dismiss' | 'answer'

export type ActCardActionRequest = {
  type: typeof BUI_ACT_CARD_ACTION_MESSAGE
  taskId: string
  action: CardAction
  text?: string
}
