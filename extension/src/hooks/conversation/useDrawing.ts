import { useRef } from 'react'

import type { PenTrace } from '@/annotation/renderAnnotations'
import type { SpeechItem } from '@/services/speech/speechQueue'

import { startFastDrawing } from './drawing'

export function useDrawing(enqueueSpeech: (item: SpeechItem) => void, onTrace?: PenTrace) {
  const controllerRef = useRef<AbortController | null>(null)
  const deps = { controllerRef, enqueueSpeech, onTrace }
  return {
    forFast: (request: string) => startFastDrawing(request, deps),
    abort: () => controllerRef.current?.abort(),
  }
}
