import { useCallback, useEffect, useRef } from 'react'

import { pickFillerClip, startFillerAudio } from '@/services/fillerAudio'
import type { FillerCategory, FillerPlayback } from '@/services/fillerAudio'

export function useFillerAudio(onError?: (error: unknown) => void) {
  const activeRef = useRef<FillerPlayback | null>(null)

  const stop = useCallback(() => {
    activeRef.current?.cancel()
    activeRef.current = null
  }, [])

  const start = useCallback(
    (category: FillerCategory) => {
      stop()
      activeRef.current = startFillerAudio(pickFillerClip(category), onError)
    },
    [stop, onError],
  )

  useEffect(() => stop, [stop])

  return { start, stop }
}
