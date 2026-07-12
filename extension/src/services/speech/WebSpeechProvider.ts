import type {
  SpeechErrorReason,
  SpeechProvider,
  SpeechRecognitionState,
  SpeechTranscriptEvent,
} from './SpeechProvider'

type SpeechRecognitionResultLike = {
  isFinal: boolean
  0: { transcript: string }
}

type SpeechRecognitionEventLike = {
  results: ArrayLike<SpeechRecognitionResultLike>
}

type SpeechRecognitionErrorEventLike = {
  error: string
}

type SpeechRecognitionInstance = {
  continuous: boolean
  interimResults: boolean
  lang: string
  start: () => void
  stop: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  const globalWindow = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return globalWindow.SpeechRecognition ?? globalWindow.webkitSpeechRecognition ?? null
}

function buildTranscript(event: SpeechRecognitionEventLike): SpeechTranscriptEvent {
  let transcript = ''
  let isFinal = false

  for (let i = 0; i < event.results.length; i += 1) {
    const result = event.results[i]
    if (!result) continue
    transcript += result[0].transcript
    if (result.isFinal) isFinal = true
  }

  return { transcript: transcript.trim(), isFinal }
}

function toErrorReason(nativeError: string): SpeechErrorReason {
  switch (nativeError) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'permission-denied'
    case 'no-speech':
      return 'no-speech'
    case 'network':
      return 'network'
    case 'audio-capture':
      return 'unavailable'
    case 'aborted':
      return 'aborted'
    default:
      return 'unknown'
  }
}

export function createWebSpeechProvider(): SpeechProvider {
  const transcriptListeners = new Set<(event: SpeechTranscriptEvent) => void>()
  const stateListeners = new Set<(state: SpeechRecognitionState) => void>()
  const errorListeners = new Set<(reason: SpeechErrorReason) => void>()

  let recognition: SpeechRecognitionInstance | null = null

  function setState(next: SpeechRecognitionState) {
    stateListeners.forEach((listener) => listener(next))
  }

  function emitError(reason: SpeechErrorReason) {
    errorListeners.forEach((listener) => listener(reason))
  }

  function ensureRecognition(): SpeechRecognitionInstance | null {
    if (recognition) return recognition

    const Constructor = getSpeechRecognitionConstructor()
    if (!Constructor) {
      emitError('unavailable')
      return null
    }

    const instance = new Constructor()
    instance.continuous = true
    instance.interimResults = true
    instance.lang = navigator.language || 'en-US'

    instance.onresult = (event) => {
      const transcriptEvent = buildTranscript(event)
      transcriptListeners.forEach((listener) => listener(transcriptEvent))
    }

    instance.onerror = (event) => {
      emitError(toErrorReason(event.error))
      setState('error')
    }

    instance.onend = () => setState('idle')

    recognition = instance
    return instance
  }

  function startListening() {
    const instance = ensureRecognition()
    if (!instance) return

    setState('listening')
    instance.start()
  }

  function stopListening() {
    recognition?.stop()
  }

  function onTranscript(listener: (event: SpeechTranscriptEvent) => void) {
    transcriptListeners.add(listener)
    return () => transcriptListeners.delete(listener)
  }

  function onStateChange(listener: (state: SpeechRecognitionState) => void) {
    stateListeners.add(listener)
    return () => stateListeners.delete(listener)
  }

  function onError(listener: (reason: SpeechErrorReason) => void) {
    errorListeners.add(listener)
    return () => errorListeners.delete(listener)
  }

  return { startListening, stopListening, onTranscript, onStateChange, onError }
}
