import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { playWakeChime } from '@/services/fillerAudio'

import {
  BUI_MIC_ACTIVITY_MESSAGE,
  BUI_MIC_RECORDED_MESSAGE,
  BUI_MIC_START_MESSAGE,
  BUI_MIC_STATE_MESSAGE,
  BUI_MIC_STATUS_MESSAGE,
  BUI_MIC_STOP_MESSAGE,
} from './protocol'
import type { MicRecordedMessage, MicStartReply, MicStateMessage, MicStatus } from './protocol'
import { createPushToTalkVoiceService } from './PushToTalkVoiceService'
import type { VoiceErrorReason, VoiceService } from './VoiceService'
import { createVoiceEvents } from './voiceEvents'

const ACTIVITY_THROTTLE_MS = 500
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'input', 'wheel', 'scroll'] as const

function send<T>(message: { type: string }): Promise<T | undefined> {
  return chrome.runtime.sendMessage<{ type: string }, T>(message).catch(() => undefined)
}

function chimeIfVisible() {
  if (document.visibilityState === 'visible') playWakeChime()
}

export function createOffscreenVoiceService(): VoiceService {
  const events = createVoiceEvents()
  const fallback = createPushToTalkVoiceService()
  let usingFallback = false
  let lastActivityAt = 0

  fallback.onRecording(events.emitRecording)
  fallback.onError(events.emitError)
  fallback.onStateChange((state) => {
    if (usingFallback) events.setState(state)
  })

  function noteActivity() {
    const now = Date.now()
    if (now - lastActivityAt < ACTIVITY_THROTTLE_MS) return
    lastActivityAt = now
    void send({ type: BUI_MIC_ACTIVITY_MESSAGE })
  }

  function watchActivity(on: boolean) {
    for (const type of ACTIVITY_EVENTS) {
      if (on) window.addEventListener(type, noteActivity, { capture: true, passive: true })
      else window.removeEventListener(type, noteActivity, { capture: true })
    }
  }

  function setListening(listening: boolean) {
    if (listening === (events.current() === 'listening')) return
    watchActivity(listening)
    events.setState(listening ? 'listening' : 'idle')
  }

  function handleRecorded(message: MicRecordedMessage) {
    watchActivity(false)
    chimeIfVisible()
    if (!message.recording) {
      events.emitError('no-speech')
      events.setState('idle')
      return
    }
    const { audio, contentType, transcript, sttMs } = message.recording
    events.setState('transcribing')
    events.emitRecording({
      blob: new Blob([base64ToArrayBuffer(audio)], { type: contentType }),
      contentType,
      transcript,
      sttMs,
    })
  }

  chrome.runtime.onMessage.addListener((message: { type?: string }) => {
    if (message?.type === BUI_MIC_STATE_MESSAGE) {
      if (!usingFallback) setListening((message as MicStateMessage).listening)
    } else if (message?.type === BUI_MIC_RECORDED_MESSAGE) {
      handleRecorded(message as MicRecordedMessage)
    }
    return undefined
  })

  void send<MicStatus>({ type: BUI_MIC_STATUS_MESSAGE }).then((status) => {
    if (!status?.listening) return
    setListening(true)
    noteActivity()
  })

  async function startListening() {
    playWakeChime()
    const reply = await send<MicStartReply>({ type: BUI_MIC_START_MESSAGE })
    if (reply?.ok) {
      usingFallback = false
      setListening(true)
      return
    }
    if (!reply || reply.reason === 'no-offscreen') {
      usingFallback = true
      await fallback.startListening()
      return
    }
    events.emitError(reply.reason)
    events.setState('error')
  }

  function stopListening() {
    if (usingFallback) {
      fallback.stopListening()
      return
    }
    void send({ type: BUI_MIC_STOP_MESSAGE })
  }

  function finishTurn(error?: { reason: VoiceErrorReason }) {
    if (error) events.emitError(error.reason)
    events.setState('idle')
  }

  return {
    startListening,
    stopListening,
    finishTurn,
    onRecording: events.onRecording,
    onStateChange: events.onStateChange,
    onError: events.onError,
  }
}
