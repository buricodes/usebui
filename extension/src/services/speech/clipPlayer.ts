import { notify, trySend } from '@/messaging'
import type { AnyRequest, ResponseOf } from '@/messaging'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import {
  BUI_OFFSCREEN_CHIME_MESSAGE,
  BUI_OFFSCREEN_ENSURE_MESSAGE,
  BUI_OFFSCREEN_FADE_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
} from '@/offscreen/protocol'

import { synthChime } from './chimes'
import type { ChimeKind } from './chimes'
import {
  decodeAudioBuffer,
  fadeOutPageAudio,
  getMasterGain,
  getSharedAudioContext,
  safeStopSource,
} from './pagePlayback'

export type PlayingClip = { durationS: number; ended: Promise<void>; stop: () => void }

async function toOffscreen<M extends AnyRequest>(
  message: M,
): Promise<ResponseOf<M['type']> | undefined> {
  const reply = await trySend(message)
  if (reply !== undefined) return reply
  await trySend({ type: BUI_OFFSCREEN_ENSURE_MESSAGE })
  return trySend(message)
}

function offscreenClip(id: string, durationS: number): PlayingClip {
  let timer: ReturnType<typeof setTimeout> | undefined
  const ended = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, durationS * 1000)
  })
  return {
    durationS,
    ended,
    stop: () => {
      clearTimeout(timer)
      notify({ type: BUI_OFFSCREEN_STOP_AUDIO_MESSAGE, id })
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
  const reply = await toOffscreen({
    type: BUI_OFFSCREEN_PLAY_MESSAGE,
    id,
    audio: arrayBufferToBase64(buffer),
  })
  if (reply?.ok) return offscreenClip(id, reply.durationS)
  if (reply) throw new Error(reply.error)
  return playInPage(buffer, isCancelled)
}

export async function playChime(kind: ChimeKind): Promise<void> {
  if (await toOffscreen({ type: BUI_OFFSCREEN_CHIME_MESSAGE, kind })) return
  const context = getSharedAudioContext()
  if (context.state === 'suspended') await context.resume().catch(() => undefined)
  if (context.state === 'running') synthChime(context, kind)
}

export function fadeOutAudio(): void {
  fadeOutPageAudio()
  notify({ type: BUI_OFFSCREEN_FADE_MESSAGE })
}
