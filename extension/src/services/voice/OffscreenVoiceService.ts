import { listen, notify, trySend } from '@/messaging'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { playChime } from '@/services/speech'

import {
  BUI_MIC_ACTIVITY_MESSAGE,
  BUI_MIC_RECORDED_MESSAGE,
  BUI_MIC_START_MESSAGE,
  BUI_MIC_STATE_MESSAGE,
  BUI_MIC_STATUS_MESSAGE,
  BUI_MIC_STOP_MESSAGE,
} from './protocol'
import type { MicRecordedMessage } from './protocol'
import type { VoiceErrorReason, VoiceService } from './VoiceService'
import { pageKeyterms } from './keyterms'
import { createVoiceEvents } from './voiceEvents'

const ACTIVITY_THROTTLE_MS = 500
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel'] as const

function chimeIfVisible() {
  if (document.visibilityState === 'visible') void playChime('wake')
}

export function createOffscreenVoiceService(): VoiceService {
  const events = createVoiceEvents()
  let lastActivityAt = 0

  function noteActivity(event?: Event) {
    if (event?.type === 'pointermove' && !(event as PointerEvent).shiftKey) return
    const now = Date.now()
    if (now - lastActivityAt < ACTIVITY_THROTTLE_MS) return
    lastActivityAt = now
    notify({ type: BUI_MIC_ACTIVITY_MESSAGE })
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

  listen(BUI_MIC_STATE_MESSAGE, (message) => {
    setListening(message.listening)
    return undefined
  })
  listen(BUI_MIC_RECORDED_MESSAGE, (message) => {
    handleRecorded(message)
    return undefined
  })

  void trySend({ type: BUI_MIC_STATUS_MESSAGE }).then((status) => {
    if (!status?.listening) return
    setListening(true)
    noteActivity()
  })

  async function startListening() {
    void playChime('wake')
    const reply = await trySend({ type: BUI_MIC_START_MESSAGE, keyterms: pageKeyterms() })
    if (reply?.ok) {
      setListening(true)
      return
    }
    events.emitError(reply?.reason ?? 'unknown')
    events.setState('error')
  }

  function stopListening() {
    notify({ type: BUI_MIC_STOP_MESSAGE })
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
