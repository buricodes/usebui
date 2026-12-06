export type VoiceState = 'idle' | 'listening' | 'transcribing' | 'error'

export type VoiceRecordingEvent = {
  blob: Blob
  contentType: string
  transcript?: string
  sttMs?: number
}

export type VoiceErrorReason =
  | 'permission-denied'
  | 'needs-grant'
  | 'mic-blocked'
  | 'no-speech'
  | 'unavailable'
  | 'aborted'
  | 'unknown'

export type VoiceService = {
  startListening: () => void | Promise<void>
  stopListening: () => void
  onRecording: (listener: (event: VoiceRecordingEvent) => void) => () => void
  onStateChange: (listener: (state: VoiceState) => void) => () => void
  onError: (listener: (reason: VoiceErrorReason) => void) => () => void
  finishTurn: (error?: { reason: VoiceErrorReason }) => void
}
