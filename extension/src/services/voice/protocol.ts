import type { VoiceErrorReason } from './VoiceService'

export const BUI_MIC_START_MESSAGE = 'bui/mic-start'
export const BUI_MIC_STOP_MESSAGE = 'bui/mic-stop'
export const BUI_MIC_STATUS_MESSAGE = 'bui/mic-status'
export const BUI_MIC_ACTIVITY_MESSAGE = 'bui/mic-activity'
export const BUI_MIC_STATE_MESSAGE = 'bui/mic-state'
export const BUI_MIC_RECORDED_MESSAGE = 'bui/mic-recorded'
export const BUI_STT_TOKEN_MESSAGE = 'bui/stt-token'

export type MicStartMessage = { type: typeof BUI_MIC_START_MESSAGE; keyterms?: string[] }

export type MicStartReply = { ok: true } | { ok: false; reason: VoiceErrorReason }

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
