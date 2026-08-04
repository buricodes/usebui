import { useEffect, useRef, useState } from 'react'

import { createVoiceService } from '@/services/voice'
import type { VoiceErrorReason, VoiceState } from '@/services/voice'

type UseVoiceInputOptions = {
  onTranscript: (transcript: string, isFinal: boolean) => void
  onError?: (reason: VoiceErrorReason) => void
  onStateChange?: (state: VoiceState) => void
}

export function useVoiceInput({ onTranscript, onError, onStateChange }: UseVoiceInputOptions) {
  const [state, setState] = useState<VoiceState>('idle')
  const serviceRef = useRef(createVoiceService())
  const onTranscriptRef = useRef(onTranscript)
  const onErrorRef = useRef(onError)
  const onStateChangeRef = useRef(onStateChange)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    onStateChangeRef.current = onStateChange
  }, [onStateChange])

  useEffect(() => {
    const service = serviceRef.current

    const unsubscribeTranscript = service.onTranscript((event) => {
      onTranscriptRef.current(event.transcript, event.isFinal)
    })
    const unsubscribeState = service.onStateChange((next) => {
      setState(next)
      onStateChangeRef.current?.(next)
    })
    const unsubscribeError = service.onError((reason) => onErrorRef.current?.(reason))

    return () => {
      unsubscribeTranscript()
      unsubscribeState()
      unsubscribeError()
    }
  }, [])

  function start() {
    serviceRef.current.startListening()
  }

  function stop() {
    serviceRef.current.stopListening()
  }

  return { state, start, stop }
}
