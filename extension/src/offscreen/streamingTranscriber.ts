import { arrayBufferToBase64 } from '@/lib/audioEncoding'

const REALTIME_URL = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime'
const SAMPLE_RATE = 16000
const FRAME_SIZE = 4096
const COMMIT_PADDING_SAMPLES = 1600
const COMMIT_TIMEOUT_MS = 2000

export type StreamingTranscriber = {
  finish: () => Promise<string | null>
  cancel: () => void
}

type RealtimeMessage = { message_type?: string; text?: string; error?: string }

function toPcm16(samples: Float32Array): ArrayBuffer {
  const pcm = new Int16Array(samples.length)
  samples.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample))
    pcm[index] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff
  })
  return pcm.buffer
}

function socketUrl(token: string, keyterms: string[]): string {
  const params = new URLSearchParams({
    model_id: 'scribe_v2_realtime',
    audio_format: 'pcm_16000',
    commit_strategy: 'manual',
    language_code: 'en',
    token,
  })
  keyterms.forEach((term) => params.append('keyterms', term))
  return `${REALTIME_URL}?${params}`
}

export function startStreamingTranscriber(
  stream: MediaStream,
  token: Promise<string | null>,
  keyterms: string[] = [],
): StreamingTranscriber {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE })
  const source = context.createMediaStreamSource(stream)
  const processor = context.createScriptProcessor(FRAME_SIZE, 1, 1)
  const queued: string[] = []
  const committed: string[] = []
  let socket: WebSocket | null = null
  let failed = false
  let onCommitted: (() => void) | null = null

  function send(samples: Float32Array, commit = false) {
    const message = JSON.stringify({
      message_type: 'input_audio_chunk',
      audio_base_64: arrayBufferToBase64(toPcm16(samples)),
      sample_rate: SAMPLE_RATE,
      commit,
    })
    if (socket?.readyState === WebSocket.OPEN) socket.send(message)
    else queued.push(message)
  }

  function fail() {
    failed = true
    onCommitted?.()
  }

  processor.onaudioprocess = (event) => {
    if (!failed) send(new Float32Array(event.inputBuffer.getChannelData(0)))
  }
  source.connect(processor)
  processor.connect(context.destination)

  void token.then((value) => {
    if (!value) return fail()
    const opened = new WebSocket(socketUrl(value, keyterms))
    socket = opened
    opened.onopen = () => queued.splice(0).forEach((message) => opened.send(message))
    opened.onerror = fail
    opened.onclose = () => onCommitted?.()
    opened.onmessage = (event) => {
      let message: RealtimeMessage
      try {
        message = JSON.parse(String(event.data)) as RealtimeMessage
      } catch {
        return fail()
      }
      if (message.error || message.message_type?.endsWith('error')) return fail()
      if (message.message_type !== 'committed_transcript') return
      if (message.text) committed.push(message.text)
      onCommitted?.()
    }
  })

  function release() {
    processor.onaudioprocess = null
    processor.disconnect()
    source.disconnect()
    void context.close()
    socket?.close()
  }

  async function finish(): Promise<string | null> {
    processor.onaudioprocess = null
    if (failed || !socket) {
      release()
      return null
    }
    send(new Float32Array(COMMIT_PADDING_SAMPLES), true)
    await new Promise<void>((resolve) => {
      onCommitted = resolve
      setTimeout(resolve, COMMIT_TIMEOUT_MS)
    })
    release()
    const text = committed.join(' ').trim()
    return failed || !text ? null : text
  }

  return { finish, cancel: release }
}
