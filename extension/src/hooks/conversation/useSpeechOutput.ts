import { useEffect, useRef, useState } from 'react'

import { AWAITING_SPEECH_TIMEOUT_MS } from '@/const/voice'
import { isBackendError } from '@/lib/backendError'
import { showErrorNotice } from '@/lib/errorNotice'
import type { NarratedMessage } from '@/narration'
import { createSpeechQueue } from '@/services/speech'
import type { SpeechItem, SpeechQueue } from '@/services/speech'

type SpeechOutputCallbacks = {
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onSpeakingChange?: (speaking: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
}

export function useSpeechOutput({
  onAwaitingSpeechChange,
  onSpeakingChange,
  onAudioErrorChange,
}: SpeechOutputCallbacks) {
  const [isAwaitingSpeech, setIsAwaitingSpeechState] = useState(false)
  const queueRef = useRef<SpeechQueue | null>(null)
  if (queueRef.current == null) queueRef.current = createSpeechQueue()

  function setIsAwaitingSpeech(next: boolean) {
    setIsAwaitingSpeechState(next)
    onAwaitingSpeechChange?.(next)
  }

  function setAudioError(next: boolean) {
    onAudioErrorChange?.(next)
  }

  function stopAllAudio() {
    queueRef.current?.interrupt()
    onSpeakingChange?.(false)
  }

  function enqueueClip(item: SpeechItem) {
    queueRef.current?.enqueue(item)
  }

  function enqueueSpeech(item: SpeechItem) {
    enqueueClip({
      ...item,
      onStart: () => {
        item.onStart?.()
        onSpeakingChange?.(true)
      },
      onEnd: () => {
        item.onEnd?.()
        onSpeakingChange?.(false)
      },
      onError: (error) => {
        item.onError?.(error)
        if (isBackendError(error)) showErrorNotice(error, item.text || undefined)
        setAudioError(true)
        setIsAwaitingSpeech(false)
        onSpeakingChange?.(false)
      },
    })
  }

  function speakAndClearOnFinish(text: string) {
    enqueueSpeech({ id: crypto.randomUUID(), text, onEnd: () => setIsAwaitingSpeech(false) })
  }

  function applyNarration(narrated: NarratedMessage | null) {
    if (narrated?.speech) speakAndClearOnFinish(narrated.speech)
  }

  useEffect(() => {
    if (!isAwaitingSpeech) return
    const timer = setTimeout(() => {
      stopAllAudio()
      setIsAwaitingSpeech(false)
      onSpeakingChange?.(false)
    }, AWAITING_SPEECH_TIMEOUT_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAwaitingSpeech])

  return {
    setIsAwaitingSpeech,
    setAudioError,
    stopAllAudio,
    enqueueClip,
    enqueueSpeech,
    speakAndClearOnFinish,
    applyNarration,
  }
}
