import { playAudioBuffer } from './playAudio'
import { requestSpeechAudio } from './requestSpeech'

export { arrayBufferToBase64 } from './audioEncoding'
export { synthesizeSpeech } from './speechClient'
export { BUI_SPEAK_MESSAGE } from './protocol'
export type { SpeakMessageRequest } from './protocol'

export async function speakText(text: string): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed) return

  const speech = await requestSpeechAudio(trimmed)
  if (speech) await playAudioBuffer(speech.buffer)
}
