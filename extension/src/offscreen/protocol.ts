import type { ChimeKind } from '@/services/speech/chimes'
import type { EncodedRecording } from '@/services/voice/protocol'

export const BUI_OFFSCREEN_ENSURE_MESSAGE = 'bui/offscreen-ensure'

export const BUI_OFFSCREEN_START_MESSAGE = 'bui/offscreen-mic-start'
export const BUI_OFFSCREEN_STOP_MESSAGE = 'bui/offscreen-mic-stop'
export const BUI_OFFSCREEN_STATUS_MESSAGE = 'bui/offscreen-mic-status'
export const BUI_OFFSCREEN_FINISHED_MESSAGE = 'bui/offscreen-mic-finished'
export const BUI_OFFSCREEN_HEARTBEAT_MESSAGE = 'bui/offscreen-mic-heartbeat'

export const BUI_OFFSCREEN_PLAY_MESSAGE = 'bui/offscreen-audio-play'
export const BUI_OFFSCREEN_STOP_AUDIO_MESSAGE = 'bui/offscreen-audio-stop'
export const BUI_OFFSCREEN_FADE_MESSAGE = 'bui/offscreen-audio-fade'
export const BUI_OFFSCREEN_CHIME_MESSAGE = 'bui/offscreen-audio-chime'
export const BUI_OFFSCREEN_CLIP_ENDED_MESSAGE = 'bui/offscreen-audio-ended'
export const BUI_OFFSCREEN_STREAM_START_MESSAGE = 'bui/offscreen-audio-stream-start'
export const BUI_OFFSCREEN_STREAM_APPEND_MESSAGE = 'bui/offscreen-audio-stream-append'

export type OffscreenStartMessage = {
  type: typeof BUI_OFFSCREEN_START_MESSAGE
  tabId: number
  keyterms: string[]
}

export type OffscreenFinishedMessage = {
  type: typeof BUI_OFFSCREEN_FINISHED_MESSAGE
  startTabId: number
  recording: EncodedRecording | null
}

export type OffscreenPlayMessage = {
  type: typeof BUI_OFFSCREEN_PLAY_MESSAGE
  id: string
  audio: string
}

export type OffscreenStreamPart = { b64: string; sampleRate: number; last: boolean }

export type OffscreenStreamStartMessage = {
  type: typeof BUI_OFFSCREEN_STREAM_START_MESSAGE
  id: string
  parts: OffscreenStreamPart[]
}

export type OffscreenStreamAppendMessage = {
  type: typeof BUI_OFFSCREEN_STREAM_APPEND_MESSAGE
  id: string
  parts: OffscreenStreamPart[]
}

export type StreamReply = { ok: true } | { ok: false; error: string }

export type OffscreenStopAudioMessage = {
  type: typeof BUI_OFFSCREEN_STOP_AUDIO_MESSAGE
  id: string
}

export type OffscreenChimeMessage = { type: typeof BUI_OFFSCREEN_CHIME_MESSAGE; kind: ChimeKind }

export type ClipReply = { ok: true; durationS: number } | { ok: false; error: string }

export type OffscreenClipEndedMessage = {
  type: typeof BUI_OFFSCREEN_CLIP_ENDED_MESSAGE
  id: string
}
