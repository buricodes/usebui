import { playAudioBuffer } from './playAudio'
import { requestSpeechAudio } from './requestSpeech'
import type { AudioPlayback } from './playAudio'

export { arrayBufferToBase64 } from '@/utils/audioEncoding'
export { synthesizeSpeech } from './speechClient'
export { BUI_SPEAK_MESSAGE } from './protocol'
export type { SpeakMessageRequest } from './protocol'
export {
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

export function speakText(
  text: string,
  onStart?: () => void,
  onError?: (error: unknown) => void,
): SpeechPlayback {
  const trimmed = text.trim()
  if (!trimmed) {
    onStart?.()
    return { cancel: () => {} }
  }

  let cancelled = false
  let playback: AudioPlayback | null = null

  requestSpeechAudio(trimmed).then((speech) => {
    if (cancelled) return
    if (speech) {
      playback = playAudioBuffer(speech.buffer, onStart, onError)
    } else {
      onStart?.()
    }
  })

  return {
    cancel: () => {
      cancelled = true
      playback?.cancel()
    },
  }
}
