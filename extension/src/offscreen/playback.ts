import { listen, notify } from '@/messaging'
import { AUDIO_FADE_DURATION_S } from '@/const/voice'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { describeException } from '@/lib/backendError'
import { synthChime } from '@/services/speech/chimes'
import {
  BUI_OFFSCREEN_CHIME_MESSAGE,
  BUI_OFFSCREEN_CLIP_ENDED_MESSAGE,
  BUI_OFFSCREEN_FADE_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
  BUI_OFFSCREEN_STREAM_APPEND_MESSAGE,
  BUI_OFFSCREEN_STREAM_START_MESSAGE,
} from '@/offscreen/protocol'
import type {
  ClipReply,
  OffscreenPlayMessage,
  OffscreenStreamPart,
  StreamReply,
} from '@/offscreen/protocol'

import { pcm16ToFloats } from './pcm'

const context = new AudioContext()
const master = context.createGain()
master.connect(context.destination)

const STREAM_LEAD_S = 0.12
const SCHEDULE_MARGIN_S = 0.02

type Clip = { stop: () => void; gain: GainNode; tabId: number | undefined }
const playing = new Map<string, Clip>()

type Stream = { gain: GainNode; sources: Set<AudioBufferSourceNode>; at: number; last: boolean }
const streams = new Map<string, Stream>()

function stop(id: string) {
  const clip = playing.get(id)
  playing.delete(id)
  clip?.stop()
}

function silence(source: AudioBufferSourceNode) {
  try {
    source.stop()
  } catch {
    return
  }
}

function ended(id: string, gain: GainNode) {
  if (playing.get(id)?.gain === gain) playing.delete(id)
  notify({ type: BUI_OFFSCREEN_CLIP_ENDED_MESSAGE, id })
}

function stopStream(id: string) {
  const stream = streams.get(id)
  streams.delete(id)
  stream?.sources.forEach((source) => {
    source.onended = null
    silence(source)
  })
}

function endIfDone(id: string, stream: Stream) {
  if (!stream.last || stream.sources.size > 0 || streams.get(id) !== stream) return
  streams.delete(id)
  ended(id, stream.gain)
}

function schedule(id: string, stream: Stream, part: OffscreenStreamPart) {
  const samples = pcm16ToFloats(base64ToArrayBuffer(part.b64))
  if (samples.length === 0) return
  const buffer = context.createBuffer(1, samples.length, part.sampleRate)
  buffer.copyToChannel(samples, 0)
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(stream.gain)
  const at = Math.max(stream.at, context.currentTime + SCHEDULE_MARGIN_S)
  source.start(at)
  stream.at = at + buffer.duration
  stream.sources.add(source)
  source.onended = () => {
    stream.sources.delete(source)
    endIfDone(id, stream)
  }
}

function append(id: string, parts: OffscreenStreamPart[]) {
  const stream = streams.get(id)
  if (!stream) return
  for (const part of parts) {
    if (part.b64) schedule(id, stream, part)
    if (part.last) stream.last = true
  }
  endIfDone(id, stream)
}

async function startStream(
  id: string,
  parts: OffscreenStreamPart[],
  tabId: number | undefined,
): Promise<StreamReply> {
  try {
    if (context.state === 'suspended') await context.resume()
    stop(id)
    const gain = context.createGain()
    gain.connect(master)
    const at = context.currentTime + STREAM_LEAD_S
    streams.set(id, { gain, sources: new Set(), at, last: false })
    playing.set(id, { gain, tabId, stop: () => stopStream(id) })
    append(id, parts)
    return { ok: true }
  } catch (error) {
    stopStream(id)
    return { ok: false, error: describeException(error) }
  }
}

async function play(
  { id, audio }: OffscreenPlayMessage,
  tabId: number | undefined,
): Promise<ClipReply> {
  try {
    if (context.state === 'suspended') await context.resume()
    const decoded = await context.decodeAudioData(base64ToArrayBuffer(audio))
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = decoded
    source.connect(gain).connect(master)
    source.onended = () => ended(id, gain)
    playing.set(id, { gain, tabId, stop: () => silence(source) })
    source.start()
    return { ok: true, durationS: decoded.duration }
  } catch (error) {
    return { ok: false, error: describeException(error) }
  }
}

function fadeOut(tabId: number | undefined) {
  const now = context.currentTime
  const fading = [...playing].filter(([, clip]) => clip.tabId === tabId)
  for (const [, { gain }] of fading) {
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + AUDIO_FADE_DURATION_S)
  }
  setTimeout(() => fading.forEach(([id]) => stop(id)), AUDIO_FADE_DURATION_S * 1000)
}

listen(BUI_OFFSCREEN_PLAY_MESSAGE, (message, sender) => play(message, sender.tab?.id))
listen(BUI_OFFSCREEN_STREAM_START_MESSAGE, (message, sender) =>
  startStream(message.id, message.parts, sender.tab?.id),
)
listen(BUI_OFFSCREEN_STREAM_APPEND_MESSAGE, (message) => {
  append(message.id, message.parts)
  return undefined
})
listen(BUI_OFFSCREEN_STOP_AUDIO_MESSAGE, (message) => {
  stop(message.id)
  return { ok: true }
})
listen(BUI_OFFSCREEN_FADE_MESSAGE, (_message, sender) => {
  fadeOut(sender.tab?.id)
  return { ok: true }
})
listen(BUI_OFFSCREEN_CHIME_MESSAGE, async (message) => {
  await context.resume()
  synthChime(context, message.kind)
  return { ok: true }
})
