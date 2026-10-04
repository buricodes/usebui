import { playChime } from '@/services/speech'

import { openMicrophone, startRecorder, toErrorReason } from './recorder'
import type { Recorder } from './recorder'
import type { VoiceErrorReason, VoiceRecordingEvent, VoiceService } from './VoiceService'
import { createVoiceEvents } from './voiceEvents'

export function createPushToTalkVoiceService(): VoiceService {
  const events = createVoiceEvents()
  let recorder: Recorder | null = null

  function handleFinished(recording: VoiceRecordingEvent | null) {
    recorder = null
    void playChime('wake')
    if (!recording) {
      events.emitError('no-speech')
      events.setState('idle')
      return
    }
    events.setState('transcribing')
    events.emitRecording(recording)
  }

  async function startListening() {
    void playChime('wake')
    try {
      recorder = startRecorder(await openMicrophone(), handleFinished)
    } catch (error) {
      events.emitError(toErrorReason(error))
      events.setState('error')
      return
    }
    events.setState('listening')
  }

  function stopListening() {
    if (recorder) {
      recorder.stop()
      return
    }
    events.setState('idle')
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
