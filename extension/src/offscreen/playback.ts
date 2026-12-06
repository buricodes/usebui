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
} from '@/offscreen/protocol'
import type { ClipReply, OffscreenPlayMessage } from '@/offscreen/protocol'

const context = new AudioContext()
const master = context.createGain()
master.connect(context.destination)

type Clip = { source: AudioBufferSourceNode; gain: GainNode; tabId: number | undefined }
const playing = new Map<string, Clip>()

function stop(id: string) {
  const clip = playing.get(id)
  playing.delete(id)
  try {
    clip?.source.stop()
  } catch {
    return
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
    source.onended = () => {
      if (playing.get(id)?.source === source) playing.delete(id)
      notify({ type: BUI_OFFSCREEN_CLIP_ENDED_MESSAGE, id })
    }
    playing.set(id, { source, gain, tabId })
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
