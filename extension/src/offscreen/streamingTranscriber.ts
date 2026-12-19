import { LISTEN_SAMPLE_RATE, dialectFor } from '@/offscreen/listenDialects'
import type { ListenDialect, ListenGrant, Reading } from '@/offscreen/listenDialects'

const FRAME_SIZE = 4096
const FINISH_TIMEOUT_MS = 2000

export type StreamingTranscriber = {
  finish: () => Promise<string | null>
  cancel: () => void
}

function toPcm16(samples: Float32Array): ArrayBuffer {
  const pcm = new Int16Array(samples.length)
  samples.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample))
    pcm[index] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff
  })
  return pcm.buffer
}

function parse(data: unknown): unknown {
  try {
    return JSON.parse(String(data))
  } catch {
    return null
  }
}

function openAudio(stream: MediaStream) {
  const context = new AudioContext({ sampleRate: LISTEN_SAMPLE_RATE })
  const source = context.createMediaStreamSource(stream)
  const processor = context.createScriptProcessor(FRAME_SIZE, 1, 1)
  source.connect(processor)
  processor.connect(context.destination)
  return {
    processor,
    close() {
      processor.onaudioprocess = null
      processor.disconnect()
      source.disconnect()
      void context.close()
    },
  }
}

type SocketEvents = { take: (reading: Reading) => void; fail: () => void; closed: () => void }

function attach(
  opened: WebSocket,
  dialect: ListenDialect,
  queued: (string | ArrayBuffer)[],
  on: SocketEvents,
): WebSocket {
  opened.onopen = () => queued.splice(0).forEach((message) => opened.send(message))
  opened.onerror = on.fail
  opened.onclose = on.closed
  opened.onmessage = (event) => on.take(dialect.read(parse(event.data)))
  return opened
}

export function startStreamingTranscriber(
  stream: MediaStream,
  grant: Promise<ListenGrant | null>,
  keyterms: string[] = [],
): StreamingTranscriber {
  const audio = openAudio(stream)
  const queued: (string | ArrayBuffer)[] = []
  const heard: string[] = []
  let dialect: ListenDialect | null = null
  let socket: WebSocket | null = null
  let finishing = false
  let released = false
  let failed = false
  let onDone: (() => void) | null = null

  function send(message: string | ArrayBuffer) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(message)
    else queued.push(message)
  }

  function fail() {
    failed = true
    onDone?.()
  }

  function take(reading: Reading) {
    if (reading.failed) return fail()
    if (reading.text?.trim()) heard.push(reading.text.trim())
    if (reading.done) onDone?.()
  }

  audio.processor.onaudioprocess = (event) => {
    if (failed) return
    const pcm = toPcm16(new Float32Array(event.inputBuffer.getChannelData(0)))
    if (dialect) send(dialect.audio(pcm))
    else queued.push(pcm)
  }

  void grant.then((value) => {
    const chosen = value && dialectFor(value.provider)
    if (!value || !chosen) return fail()
    if (released) return
    dialect = chosen
    const pending = queued.splice(0)
    queued.push(...pending.map((item) => (typeof item === 'string' ? item : chosen.audio(item))))
    socket = attach(chosen.connect(value.token, keyterms), chosen, queued, {
      take,
      fail,
      closed: () => (finishing ? onDone?.() : fail()),
    })
  })

  function release() {
    released = true
    audio.close()
    socket?.close()
  }

  async function finish(): Promise<string | null> {
    audio.processor.onaudioprocess = null
    if (failed || !socket || !dialect) {
      release()
      return null
    }
    finishing = true
    dialect.closing().forEach(send)
    await new Promise<void>((resolve) => {
      onDone = resolve
      setTimeout(resolve, FINISH_TIMEOUT_MS)
    })
    release()
    const text = heard.join(' ').trim()
    return failed || !text ? null : text
  }

  return { finish, cancel: release }
}
