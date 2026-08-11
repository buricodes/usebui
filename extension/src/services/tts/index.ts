import { playAudioBuffer } from './playAudio'
import { requestSpeechAudio } from './requestSpeech'
import type { AudioPlayback } from './playAudio'

export { arrayBufferToBase64 } from '@/utils/audioEncoding'
export { synthesizeSpeech } from './speechClient'
export { BUI_SPEAK_MESSAGE } from './protocol'
export type { SpeakMessageRequest } from './protocol'
export {
  fadeOutAudio,
  getSharedAudioContext,
  playAudioBuffer,
  unlockAudioContext,
  watchAudioContextLifecycle,
} from './playAudio'
export type { AudioPlayback } from './playAudio'
export { createTurnAudioQueue } from './audioQueue'
export type { AudioChunk, TurnAudioQueue } from './audioQueue'

export type SpeechPlayback = {
  cancel: () => void
}

export type SpeakTextOptions = {
  onStart?: () => void
  onEnd?: () => void
  onError?: (error: unknown) => void
}

export function speakText(
  text: string,
  { onStart, onEnd, onError }: SpeakTextOptions = {},
): SpeechPlayback {
  const trimmed = text.trim()
  if (!trimmed) {
    onStart?.()
    onEnd?.()
    return { cancel: () => {} }
  }

  let cancelled = false
  let playback: AudioPlayback | null = null

  requestSpeechAudio(trimmed).then((speech) => {
    if (cancelled) return
    if (speech) {
      playback = playAudioBuffer(speech.buffer, { onStart, onEnd, onError })
    } else {
      onStart?.()
      onEnd?.()
    }
  })

  return {
    cancel: () => {
      cancelled = true
      playback?.cancel()
    },
  }
}
