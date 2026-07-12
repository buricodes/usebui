import { useEffect, useRef, useState } from 'react'

import { createSpeechProvider } from '@/services/speech'
import type { SpeechErrorReason, SpeechRecognitionState } from '@/services/speech'

type UseSpeechInputOptions = {
  onTranscript: (transcript: string, isFinal: boolean) => void
  onError?: (reason: SpeechErrorReason) => void
}

export function useSpeechInput({ onTranscript, onError }: UseSpeechInputOptions) {
  const [state, setState] = useState<SpeechRecognitionState>('idle')
  const providerRef = useRef(createSpeechProvider())
  const onTranscriptRef = useRef(onTranscript)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    const provider = providerRef.current

    const unsubscribeTranscript = provider.onTranscript((event) => {
      onTranscriptRef.current(event.transcript, event.isFinal)
    })
    const unsubscribeState = provider.onStateChange(setState)
    const unsubscribeError = provider.onError((reason) => onErrorRef.current?.(reason))

    return () => {
      unsubscribeTranscript()
      unsubscribeState()
      unsubscribeError()
    }
  }, [])

  function start() {
    providerRef.current.startListening()
  }

  function stop() {
    providerRef.current.stopListening()
  }

  return { state, start, stop }
}
