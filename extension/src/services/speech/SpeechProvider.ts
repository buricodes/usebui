export type SpeechRecognitionState = 'idle' | 'listening' | 'error'

export type SpeechTranscriptEvent = {
  transcript: string
  isFinal: boolean
}

export type SpeechErrorReason =
  'permission-denied' | 'no-speech' | 'network' | 'unavailable' | 'aborted' | 'unknown'

export type SpeechProvider = {
  startListening: () => void
  stopListening: () => void
  onTranscript: (listener: (event: SpeechTranscriptEvent) => void) => () => void
  onStateChange: (listener: (state: SpeechRecognitionState) => void) => () => void
  onError: (listener: (reason: SpeechErrorReason) => void) => () => void
}
