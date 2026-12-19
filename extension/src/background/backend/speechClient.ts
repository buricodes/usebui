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

export type SpeechAudio =
  | { kind: 'clip'; buffer: ArrayBuffer; contentType: string }
  | { kind: 'pcm'; sampleRate: number; body: ReadableStream<Uint8Array> }

const PCM_TYPE = /^audio\/l16;\s*rate=(\d+)/i

export function pcmRateOf(contentType: string): number | null {
  const match = PCM_TYPE.exec(contentType)
  return match ? Number(match[1]) : null
}

export async function openSpeech(text: string): Promise<BackendResult<SpeechAudio>> {
  const result = await backendResponse('/api/v1/speech', { json: { text, stream: true } })
  if (!result.ok) return result
  const contentType = result.data.headers.get('content-type') ?? 'audio/mpeg'
  const sampleRate = pcmRateOf(contentType)
  const body = result.data.body
  if (sampleRate && body) return { ok: true, data: { kind: 'pcm', sampleRate, body } }
  const buffer = await result.data.arrayBuffer()
  return { ok: true, data: { kind: 'clip', buffer, contentType } }
}

export async function fetchSpokenNotice(reason: string): Promise<BackendResult<SynthesizedSpeech>> {
  const result = await backendResponse(`/api/v1/speech/notice/${reason}`)
  if (!result.ok) return result
  const buffer = await result.data.arrayBuffer()
  const contentType = result.data.headers.get('content-type') ?? 'audio/mpeg'
  return { ok: true, data: { buffer, contentType } }
}
