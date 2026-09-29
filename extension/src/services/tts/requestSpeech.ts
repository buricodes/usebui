import { pushDebugLogs } from '@/lib/debugLog'
import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'

import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { BUI_SPEAK_MESSAGE } from './protocol'

export type SpeechAudio = { buffer: ArrayBuffer; contentType: string }

export async function requestSpeechAudio(text: string): Promise<BackendResult<SpeechAudio>> {
  const result = await requestFromBackground<{ audio: string; contentType: string }>({
    type: BUI_SPEAK_MESSAGE,
    text,
  })
  if (!result.ok) return result

  const buffer = base64ToArrayBuffer(result.data.audio)
  pushDebugLogs([`[speech] received ${buffer.byteLength} bytes of ${result.data.contentType}`])
  return { ok: true, data: { buffer, contentType: result.data.contentType } }
}
