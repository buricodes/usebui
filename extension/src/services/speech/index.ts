import { createWebSpeechProvider } from './WebSpeechProvider'

export type {
  SpeechErrorReason,
  SpeechProvider,
  SpeechRecognitionState,
  SpeechTranscriptEvent,
} from './SpeechProvider'

export function createSpeechProvider() {
  return createWebSpeechProvider()
}
