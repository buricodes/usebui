import { useEffect, useRef, useState } from 'react'

import { createVoiceService } from '@/services/voice'
import type { VoiceErrorReason, VoiceState } from '@/services/voice'

type UseVoiceInputOptions = {
  onRecording: (blob: Blob, contentType: string) => void
  onError?: (reason: VoiceErrorReason) => void
  onStateChange?: (state: VoiceState) => void
}

export function useVoiceInput({ onRecording, onError, onStateChange }: UseVoiceInputOptions) {
  const [state, setState] = useState<VoiceState>('idle')
  const serviceRef = useRef(createVoiceService())
  const onRecordingRef = useRef(onRecording)
  const onErrorRef = useRef(onError)
  const onStateChangeRef = useRef(onStateChange)

  useEffect(() => {
    onRecordingRef.current = onRecording
  }, [onRecording])

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    onStateChangeRef.current = onStateChange
  }, [onStateChange])

  useEffect(() => {
    const service = serviceRef.current

    const unsubscribeRecording = service.onRecording((event) => {
      onRecordingRef.current(event.blob, event.contentType)
    })
    const unsubscribeState = service.onStateChange((next) => {
      setState(next)
      onStateChangeRef.current?.(next)
    })
    const unsubscribeError = service.onError((reason) => onErrorRef.current?.(reason))

    return () => {
      unsubscribeRecording()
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

  function finishTurn(error?: { reason: VoiceErrorReason }) {
    serviceRef.current.finishTurn(error)
  }

  return { state, start, stop, finishTurn }
}
