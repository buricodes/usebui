import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'

import { BUI_SPEAK_MESSAGE } from './protocol'

type SpeechAudio = { buffer: ArrayBuffer; contentType: string }

export async function requestSpeechAudio(text: string): Promise<BackendResult<SpeechAudio>> {
  const result = await requestFromBackground({
    type: BUI_SPEAK_MESSAGE,
    text,
  })
  if (!result.ok) return result

  const buffer = base64ToArrayBuffer(result.data.audio)
  return { ok: true, data: { buffer, contentType: result.data.contentType } }
}
