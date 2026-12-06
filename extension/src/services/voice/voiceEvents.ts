import type { VoiceErrorReason, VoiceRecordingEvent, VoiceState } from './VoiceService'

type Listeners<T> = Set<(value: T) => void>

function subscribe<T>(listeners: Listeners<T>, listener: (value: T) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function createVoiceEvents() {
  const recording: Listeners<VoiceRecordingEvent> = new Set()
  const state: Listeners<VoiceState> = new Set()
  const error: Listeners<VoiceErrorReason> = new Set()
  let current: VoiceState = 'idle'

  return {
    current: () => current,
    setState(next: VoiceState) {
      current = next
      state.forEach((listener) => listener(next))
    },
    emitRecording: (event: VoiceRecordingEvent) => recording.forEach((listener) => listener(event)),
    emitError: (reason: VoiceErrorReason) => error.forEach((listener) => listener(reason)),
    onRecording: (listener: (event: VoiceRecordingEvent) => void) => subscribe(recording, listener),
    onStateChange: (listener: (next: VoiceState) => void) => {
      if (current !== 'idle') listener(current)
      return subscribe(state, listener)
    },
    onError: (listener: (reason: VoiceErrorReason) => void) => subscribe(error, listener),
  }
}
