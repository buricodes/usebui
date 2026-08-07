export type VoiceState = 'idle' | 'listening' | 'transcribing' | 'error'

export type VoiceRecordingEvent = {
  blob: Blob
  contentType: string
}

export type VoiceErrorReason =
  'permission-denied' | 'no-speech' | 'network' | 'unavailable' | 'aborted' | 'unknown'

export type VoiceService = {
  startListening: () => void
  stopListening: () => void
  onRecording: (listener: (event: VoiceRecordingEvent) => void) => () => void
  onStateChange: (listener: (state: VoiceState) => void) => () => void
  onError: (listener: (reason: VoiceErrorReason) => void) => () => void
  finishTurn: (error?: { reason: VoiceErrorReason }) => void
}
