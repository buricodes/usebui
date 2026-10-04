import { backendResponse } from '@/background/backendFetch'
import { makeBackendError } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { BUI_BACKEND_URL } from '@/lib/env'

type SynthesizedSpeech = { buffer: ArrayBuffer; contentType: string }

export async function synthesizeSpeech(text: string): Promise<BackendResult<SynthesizedSpeech>> {
  if (!BUI_BACKEND_URL) {
    return {
      ok: false,
      error: makeBackendError('internal', { detail: 'no backend url configured' }),
    }
  }

  const result = await backendResponse('/api/v1/speech', { json: { text } })
  if (!result.ok) return result

  const buffer = await result.data.arrayBuffer()
  const contentType = result.data.headers.get('content-type') ?? 'audio/mpeg'
  return { ok: true, data: { buffer, contentType } }
}

export async function fetchSpokenNotice(reason: string): Promise<BackendResult<SynthesizedSpeech>> {
  const result = await backendResponse(`/api/v1/speech/notice/${reason}`)
  if (!result.ok) return result
  const buffer = await result.data.arrayBuffer()
  const contentType = result.data.headers.get('content-type') ?? 'audio/mpeg'
  return { ok: true, data: { buffer, contentType } }
}
