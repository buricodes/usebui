import { arrayBufferToBase64 } from '@/lib/audioEncoding'

import { synthChime } from './chimes'
import type { ChimeKind } from './chimes'
import {
  decodeAudioBuffer,
  fadeOutPageAudio,
  getMasterGain,
  getSharedAudioContext,
  safeStopSource,
} from './playAudio'
import {
  BUI_OFFSCREEN_CHIME_MESSAGE,
  BUI_OFFSCREEN_ENSURE_MESSAGE,
  BUI_OFFSCREEN_FADE_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
} from './protocol'
import type {
  ClipReply,
  OffscreenChimeMessage,
  OffscreenPlayMessage,
  OffscreenStopAudioMessage,
} from './protocol'

export type PlayingClip = { durationS: number; ended: Promise<void>; stop: () => void }

function send<T>(message: { type: string }): Promise<T | undefined> {
  return chrome.runtime.sendMessage<{ type: string }, T>(message).catch(() => undefined)
}

async function toOffscreen<T>(message: { type: string }): Promise<T | undefined> {
  const reply = await send<T>(message)
  if (reply !== undefined) return reply
  await send({ type: BUI_OFFSCREEN_ENSURE_MESSAGE })
  return send<T>(message)
}

function offscreenClip(id: string, durationS: number): PlayingClip {
  let timer: ReturnType<typeof setTimeout> | undefined
  const ended = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, durationS * 1000)
  })
  const message: OffscreenStopAudioMessage = { type: BUI_OFFSCREEN_STOP_AUDIO_MESSAGE, id }
  return {
    durationS,
    ended,
    stop: () => {
      clearTimeout(timer)
      void send(message)
    },
  }
}

async function playInPage(
  buffer: ArrayBuffer,
  isCancelled: () => boolean,
): Promise<PlayingClip | null> {
  const context = getSharedAudioContext()
  const decoded = await decodeAudioBuffer(context, buffer, isCancelled)
  if (!decoded) return null
  const source = context.createBufferSource()
  source.buffer = decoded
  source.connect(getMasterGain())
  const ended = new Promise<void>((resolve) => {
    source.onended = () => resolve()
  })
  source.start()
  return { durationS: decoded.duration, ended, stop: () => safeStopSource(source) }
}

export async function playClip(
  id: string,
  buffer: ArrayBuffer,
  isCancelled: () => boolean,
): Promise<PlayingClip | null> {
  const message: OffscreenPlayMessage = {
    type: BUI_OFFSCREEN_PLAY_MESSAGE,
    id,
    audio: arrayBufferToBase64(buffer),
  }
  const reply = await toOffscreen<ClipReply>(message)
  if (reply?.ok) return offscreenClip(id, reply.durationS)
  if (reply) throw new Error(reply.error)
  return playInPage(buffer, isCancelled)
}

export async function playChime(kind: ChimeKind): Promise<void> {
  const message: OffscreenChimeMessage = { type: BUI_OFFSCREEN_CHIME_MESSAGE, kind }
  if (await toOffscreen<{ ok: boolean }>(message)) return
  const context = getSharedAudioContext()
  if (context.state === 'suspended') await context.resume().catch(() => undefined)
  if (context.state === 'running') synthChime(context, kind)
}

export function fadeOutAudio(): void {
  fadeOutPageAudio()
  void send({ type: BUI_OFFSCREEN_FADE_MESSAGE })
}
