export type VoiceState = 'idle' | 'listening' | 'transcribing' | 'error'

export type VoiceTranscriptEvent = {
  transcript: string
  isFinal: boolean
}

export type VoiceErrorReason =
  'permission-denied' | 'no-speech' | 'network' | 'unavailable' | 'aborted' | 'unknown'

export type VoiceService = {
  startListening: () => void
  stopListening: () => void
  onTranscript: (listener: (event: VoiceTranscriptEvent) => void) => () => void
  onStateChange: (listener: (state: VoiceState) => void) => () => void
  onError: (listener: (reason: VoiceErrorReason) => void) => () => void
}
