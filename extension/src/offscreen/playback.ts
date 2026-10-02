import { AUDIO_FADE_DURATION_S } from '@/const/voice'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { describeException } from '@/lib/backendError'
import { synthChime } from '@/services/tts/chimes'
import {
  BUI_OFFSCREEN_CHIME_MESSAGE,
  BUI_OFFSCREEN_FADE_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
} from '@/services/tts/protocol'
import type {
  ClipReply,
  OffscreenChimeMessage,
  OffscreenPlayMessage,
  OffscreenStopAudioMessage,
} from '@/services/tts/protocol'

const context = new AudioContext()
const master = context.createGain()
master.connect(context.destination)
const playing = new Map<string, AudioBufferSourceNode>()

function stop(id: string) {
  const source = playing.get(id)
  playing.delete(id)
  try {
    source?.stop()
  } catch {
    return
  }
}

async function play({ id, audio }: OffscreenPlayMessage): Promise<ClipReply> {
  try {
    if (context.state === 'suspended') await context.resume()
    const decoded = await context.decodeAudioData(base64ToArrayBuffer(audio))
    master.gain.cancelScheduledValues(context.currentTime)
    master.gain.setValueAtTime(1, context.currentTime)
    const source = context.createBufferSource()
    source.buffer = decoded
    source.connect(master)
    source.onended = () => {
      if (playing.get(id) === source) playing.delete(id)
    }
    playing.set(id, source)
    source.start()
    return { ok: true, durationS: decoded.duration }
  } catch (error) {
    return { ok: false, error: describeException(error) }
  }
}

function fadeOut() {
  const now = context.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setValueAtTime(master.gain.value, now)
  master.gain.linearRampToValueAtTime(0, now + AUDIO_FADE_DURATION_S)
  setTimeout(() => [...playing.keys()].forEach(stop), AUDIO_FADE_DURATION_S * 1000)
}

chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, sendResponse) => {
  switch (message?.type) {
    case BUI_OFFSCREEN_PLAY_MESSAGE:
      void play(message as OffscreenPlayMessage).then(sendResponse)
      return true
    case BUI_OFFSCREEN_STOP_AUDIO_MESSAGE:
      stop((message as OffscreenStopAudioMessage).id)
      sendResponse({ ok: true })
      return undefined
    case BUI_OFFSCREEN_FADE_MESSAGE:
      fadeOut()
      sendResponse({ ok: true })
      return undefined
    case BUI_OFFSCREEN_CHIME_MESSAGE:
      void context.resume().then(() => {
        synthChime(context, (message as OffscreenChimeMessage).kind)
        sendResponse({ ok: true })
      })
      return true
    default:
      return undefined
  }
})
