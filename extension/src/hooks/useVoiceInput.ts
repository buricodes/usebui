import { useEffect, useRef, useState } from 'react'

import { createVoiceService } from '@/services/voice'
import type { VoiceErrorReason, VoiceRecordingEvent, VoiceState } from '@/services/voice'

type UseVoiceInputOptions = {
  onRecording: (recording: VoiceRecordingEvent) => void
  onError?: (reason: VoiceErrorReason) => void
  onStateChange?: (state: VoiceState) => void
}

export function useVoiceInput({ onRecording, onError, onStateChange }: UseVoiceInputOptions) {
  const [state, setState] = useState<VoiceState>('idle')
  const [service] = useState(createVoiceService)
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
    const unsubscribeRecording = service.onRecording((event) => {
      onRecordingRef.current(event)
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
  }, [service])

  async function start() {
    await service.startListening()
  }

  function stop() {
    service.stopListening()
  }

  function finishTurn(error?: { reason: VoiceErrorReason }) {
    service.finishTurn(error)
  }

  return { state, start, stop, finishTurn }
}
