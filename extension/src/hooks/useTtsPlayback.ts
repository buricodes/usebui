import { useCallback, useEffect, useRef } from 'react'

import { speakText } from '@/services/tts'
import type { SpeechPlayback } from '@/services/tts'

export function useTtsPlayback(onError?: (error: unknown) => void) {
  const activeRef = useRef<SpeechPlayback | null>(null)

  const stop = useCallback(() => {
    activeRef.current?.cancel()
    activeRef.current = null
  }, [])

  const speak = useCallback(
    (text: string, onStart?: () => void, onEnd?: () => void) => {
      stop()
      activeRef.current = speakText(text, { onStart, onEnd, onError })
    },
    [stop, onError],
  )

  useEffect(() => stop, [stop])

  return { speak, stop }
}
