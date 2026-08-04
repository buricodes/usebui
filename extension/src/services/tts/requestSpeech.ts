import { pushDebugLogs } from '@/lib/debugLog'

import { base64ToArrayBuffer } from '@/utils/audioEncoding'
import { BUI_SPEAK_MESSAGE } from './protocol'

export type SpeechAudio = { buffer: ArrayBuffer; contentType: string }

export async function requestSpeechAudio(text: string): Promise<SpeechAudio | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_SPEAK_MESSAGE, text })

    if (!response) {
      pushDebugLogs(['[speech] no audio returned (synthesis failed)'])
      return null
    }

    const { audio, contentType } = response as { audio: string; contentType: string }
    const buffer = base64ToArrayBuffer(audio)
    pushDebugLogs([`[speech] received ${buffer.byteLength} bytes of ${contentType}`])
    return { buffer, contentType }
  } catch (error) {
    pushDebugLogs([`[speech] ${error instanceof Error ? error.message : String(error)}`])
    return null
  }
}
