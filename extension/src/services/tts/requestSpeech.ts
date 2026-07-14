import { pushDebugLogs } from '@/lib/debugLog'

import { base64ToArrayBuffer } from './audioEncoding'
import { BUI_SPEAK_MESSAGE } from './protocol'

const SPEECH_TIMEOUT_MS = 30000

function timeout(ms: number): Promise<null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms))
}

export async function requestSpeechAudio(text: string): Promise<ArrayBuffer | null> {
  try {
    const response = await Promise.race([
      chrome.runtime.sendMessage({ type: BUI_SPEAK_MESSAGE, text }),
      timeout(SPEECH_TIMEOUT_MS),
    ])

    if (!response) {
      pushDebugLogs(['[kokoro] no audio returned (timed out or synthesis failed)'])
      return null
    }

    const buffer = base64ToArrayBuffer(response as string)
    pushDebugLogs([`[kokoro] received ${buffer.byteLength} bytes of audio`])
    return buffer
  } catch (error) {
    pushDebugLogs([`[kokoro] ${error instanceof Error ? error.message : String(error)}`])
    return null
  }
}
