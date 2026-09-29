export { arrayBufferToBase64 } from '@/lib/audioEncoding'
export { synthesizeSpeech } from './speechClient'
export { BUI_SPEAK_MESSAGE } from './protocol'
export type { SpeakMessageRequest } from './protocol'
export {
  fadeOutAudio,
  getSharedAudioContext,
  unlockAudioContext,
  watchAudioContextLifecycle,
} from './playAudio'
export { createSpeechQueue } from './speechQueue'
export type { SpeechItem, SpeechQueue } from './speechQueue'
