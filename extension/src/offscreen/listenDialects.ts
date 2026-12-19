import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { ProviderDeepgram, ProviderElevenLabs } from '@/types/api/apperr.generated'
import type { Provider } from '@/types/api/apperr.generated'

export const LISTEN_SAMPLE_RATE = 16000
const COMMIT_PADDING_SAMPLES = 1600

export type ListenGrant = { token: string; provider: Provider }

export type Reading = { text?: string; done?: boolean; failed?: boolean }

export type ListenDialect = {
  connect: (token: string, keyterms: string[]) => WebSocket
  audio: (pcm: ArrayBuffer) => string | ArrayBuffer
  closing: () => (string | ArrayBuffer)[]
  read: (message: unknown) => Reading
}

type ScribeMessage = { message_type?: string; text?: string; error?: string }
type DeepgramMessage = {
  type?: string
  is_final?: boolean
  channel?: { alternatives?: { transcript?: string }[] }
}

function scribeChunk(pcm: ArrayBuffer, commit: boolean): string {
  return JSON.stringify({
    message_type: 'input_audio_chunk',
    audio_base_64: arrayBufferToBase64(pcm),
    sample_rate: LISTEN_SAMPLE_RATE,
    commit,
  })
}

function withKeyterms(params: URLSearchParams, name: string, keyterms: string[]): URLSearchParams {
  keyterms.forEach((term) => params.append(name, term))
  return params
}

const scribe: ListenDialect = {
  connect: (token, keyterms) => {
    const params = new URLSearchParams({
      model_id: 'scribe_v2_realtime',
      audio_format: 'pcm_16000',
      commit_strategy: 'manual',
      language_code: 'en',
      token,
    })
    const query = withKeyterms(params, 'keyterms', keyterms)
    return new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${query}`)
  },
  audio: (pcm) => scribeChunk(pcm, false),
  closing: () => [scribeChunk(new Int16Array(COMMIT_PADDING_SAMPLES).buffer, true)],
  read: (message) => {
    const { message_type: type, text, error } = message as ScribeMessage
    if (error || type?.endsWith('error')) return { failed: true }
    return type === 'committed_transcript' ? { text, done: true } : {}
  },
}

const deepgram: ListenDialect = {
  connect: (token, keyterms) => {
    const params = new URLSearchParams({
      model: 'nova-3',
      encoding: 'linear16',
      sample_rate: String(LISTEN_SAMPLE_RATE),
      channels: '1',
      language: 'en',
      smart_format: 'true',
    })
    const query = withKeyterms(params, 'keyterm', keyterms)
    return new WebSocket(`wss://api.deepgram.com/v1/listen?${query}`, ['bearer', token])
  },
  audio: (pcm) => pcm,
  closing: () => [JSON.stringify({ type: 'CloseStream' })],
  read: (message) => {
    const { type, is_final: isFinal, channel } = message as DeepgramMessage
    if (type === 'Error') return { failed: true }
    return type === 'Results' && isFinal ? { text: channel?.alternatives?.[0]?.transcript } : {}
  },
}

const DIALECTS: Partial<Record<Provider, ListenDialect>> = {
  [ProviderElevenLabs]: scribe,
  [ProviderDeepgram]: deepgram,
}

export function dialectFor(provider: Provider): ListenDialect | undefined {
  return DIALECTS[provider]
}
