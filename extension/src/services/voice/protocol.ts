import type { VoiceErrorReason } from './VoiceService'

export const BUI_MIC_START_MESSAGE = 'bui/mic-start'
export const BUI_MIC_STOP_MESSAGE = 'bui/mic-stop'
export const BUI_MIC_STATUS_MESSAGE = 'bui/mic-status'
export const BUI_MIC_ACTIVITY_MESSAGE = 'bui/mic-activity'
export const BUI_MIC_STATE_MESSAGE = 'bui/mic-state'
export const BUI_MIC_RECORDED_MESSAGE = 'bui/mic-recorded'
export const BUI_STT_TOKEN_MESSAGE = 'bui/stt-token'

export const BUI_OFFSCREEN_START_MESSAGE = 'bui/offscreen-mic-start'
export const BUI_OFFSCREEN_STOP_MESSAGE = 'bui/offscreen-mic-stop'
export const BUI_OFFSCREEN_STATUS_MESSAGE = 'bui/offscreen-mic-status'
export const BUI_OFFSCREEN_ACTIVITY_MESSAGE = 'bui/offscreen-mic-activity'
export const BUI_OFFSCREEN_FINISHED_MESSAGE = 'bui/offscreen-mic-finished'
export const BUI_OFFSCREEN_HEARTBEAT_MESSAGE = 'bui/offscreen-mic-heartbeat'

export type MicStartReply = { ok: true } | { ok: false; reason: VoiceErrorReason | 'no-offscreen' }

export type MicStatus = { listening: boolean }

export type MicStateMessage = { type: typeof BUI_MIC_STATE_MESSAGE; listening: boolean }

export type EncodedRecording = {
  audio: string
  contentType: string
  transcript?: string
  sttMs?: number
}

export type MicRecordedMessage = {
  type: typeof BUI_MIC_RECORDED_MESSAGE
  recording: EncodedRecording | null
}

export type OffscreenStartMessage = { type: typeof BUI_OFFSCREEN_START_MESSAGE; tabId: number }

export type OffscreenFinishedMessage = {
  type: typeof BUI_OFFSCREEN_FINISHED_MESSAGE
  startTabId: number
  recording: EncodedRecording | null
}
