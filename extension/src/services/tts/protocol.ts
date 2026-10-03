import type { ChimeKind } from './chimes'

export const BUI_SPEAK_MESSAGE = 'bui/speak-message'

export type SpeakMessageRequest = {
  type: typeof BUI_SPEAK_MESSAGE
  text: string
}

export type SpeechPayload = { audio: string; contentType: string }

export const BUI_OFFSCREEN_ENSURE_MESSAGE = 'bui/offscreen-ensure'
export const BUI_OFFSCREEN_PLAY_MESSAGE = 'bui/offscreen-audio-play'
export const BUI_OFFSCREEN_STOP_AUDIO_MESSAGE = 'bui/offscreen-audio-stop'
export const BUI_OFFSCREEN_FADE_MESSAGE = 'bui/offscreen-audio-fade'
export const BUI_OFFSCREEN_CHIME_MESSAGE = 'bui/offscreen-audio-chime'

export type OffscreenPlayMessage = {
  type: typeof BUI_OFFSCREEN_PLAY_MESSAGE
  id: string
  audio: string
}

export type OffscreenStopAudioMessage = {
  type: typeof BUI_OFFSCREEN_STOP_AUDIO_MESSAGE
  id: string
}

export type OffscreenChimeMessage = { type: typeof BUI_OFFSCREEN_CHIME_MESSAGE; kind: ChimeKind }

export type ClipReply = { ok: true; durationS: number } | { ok: false; error: string }
