import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { wait } from '@/lib/timing'
import { listen, notify, trySend } from '@/messaging'
import {
  BUI_OFFSCREEN_CLIP_ENDED_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
  BUI_OFFSCREEN_STREAM_APPEND_MESSAGE,
  BUI_OFFSCREEN_STREAM_START_MESSAGE,
} from '@/offscreen/protocol'
import { createVoice } from '@/execution/fast/sayQueue'
import type { Voice } from '@/execution/fast/sayQueue'
import type { ActTabEvent } from '@/services/act/protocol'

import { openSpeech } from '../backend/speechClient'
import { ensureOffscreen } from '../offscreen'
import { pumpPcm } from './pcmPump'

const CLIP_PREFIX = 'act-'
const voices = new Map<string, Voice>()
const playing = new Set<string>()
const POLITE_POLL_MS = 300
const POLITE_LIMIT_MS = 30_000

function notePlaying(clip: string, on: boolean) {
  if (on) playing.add(clip)
  else playing.delete(clip)
}

async function quietMoment(): Promise<void> {
  for (let waited = 0; playing.size > 0 && waited < POLITE_LIMIT_MS; waited += POLITE_POLL_MS) {
    await wait(POLITE_POLL_MS)
  }
}

function clipId(voiceId: string, key: string): string {
  return `${CLIP_PREFIX}${voiceId}~${key}`
}

export function createActVoice(voiceId: string, relay: (event: ActTabEvent) => void): Voice {
  const voice = createVoice({
    play: async (key, b64) => {
      await ensureOffscreen().catch(() => undefined)
      const id = clipId(voiceId, key)
      const reply = await trySend({ type: BUI_OFFSCREEN_PLAY_MESSAGE, id, audio: b64 })
      return reply?.ok ? reply.durationS : null
    },
    playStream: async (key, parts) => {
      await ensureOffscreen().catch(() => undefined)
      const id = clipId(voiceId, key)
      const reply = await trySend({ type: BUI_OFFSCREEN_STREAM_START_MESSAGE, id, parts })
      return reply?.ok === true
    },
    appendStream: (key, parts) =>
      notify({ type: BUI_OFFSCREEN_STREAM_APPEND_MESSAGE, id: clipId(voiceId, key), parts }),
    stop: (key) => notify({ type: BUI_OFFSCREEN_STOP_AUDIO_MESSAGE, id: clipId(voiceId, key) }),
    wait,
    onSpeaking: (speaking) => {
      notePlaying(`${voiceId}~${speaking.key}`, speaking.on)
      relay({ event: 'speaking', ...speaking })
    },
    onCaption: (text, seconds) => relay({ event: 'caption', text, seconds }),
  })
  voices.set(voiceId, voice)
  return voice
}

export function forgetVoice(voiceId: string): void {
  voices.delete(voiceId)
}

export function registerClipEnds(): void {
  listen(BUI_OFFSCREEN_CLIP_ENDED_MESSAGE, (message) => {
    if (!message.id.startsWith(CLIP_PREFIX)) return
    const [voiceId, key] = message.id.slice(CLIP_PREFIX.length).split('~')
    if (voiceId && key) voices.get(voiceId)?.clipEnded(key)
  })
}

export async function speakLine(voice: Voice, key: string, text: string): Promise<void> {
  const speech = await openSpeech(text)
  await voice.idle()
  if (speech.ok && speech.data.kind === 'clip') {
    voice.audio(key, arrayBufferToBase64(speech.data.buffer))
  }
  if (speech.ok && speech.data.kind === 'pcm') {
    const { body, sampleRate } = speech.data
    await pumpPcm(body, sampleRate, (part) => voice.part(key, part)).first
  }
  await voice.speak(key, '', text)
}

export async function speakPolitely(
  text: string,
  relay: (event: ActTabEvent) => void,
): Promise<void> {
  await quietMoment()
  const voiceId = crypto.randomUUID()
  const voice = createActVoice(voiceId, relay)
  await speakLine(voice, 'line', text)
  await voice.idle()
  forgetVoice(voiceId)
}
