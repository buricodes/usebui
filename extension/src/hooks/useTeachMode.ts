import { useRef, useState } from 'react'

import type { TeachStep } from '@/ai/buiAction'

const INTERRUPT_WINDOW_MS = 2500

export type TeachStatus = 'presenting' | 'paused' | 'done'

type TeachModeDeps = {
  onPointToElement: (target: string) => Promise<boolean>
  speak: (text: string, onStart?: () => void, onEnd?: () => void) => void
  stopSpeaking: () => void
  onNarrate: (text: string) => void
}

export function useTeachMode({ onPointToElement, speak, stopSpeaking, onNarrate }: TeachModeDeps) {
  const [steps, setSteps] = useState<TeachStep[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [status, setStatus] = useState<TeachStatus>('done')
  const generation = useRef(0)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearAdvanceTimer() {
    if (advanceTimer.current === null) return
    clearTimeout(advanceTimer.current)
    advanceTimer.current = null
  }

  async function runStep(
    allSteps: TeachStep[],
    index: number,
    requestId: number,
    closing: string | undefined,
  ) {
    const step = allSteps[index]
    if (!step) {
      if (generation.current !== requestId) return
      setStatus('done')
      if (closing) {
        onNarrate(closing)
        speak(closing)
      }
      return
    }

    setCurrentIndex(index)
    const found = await onPointToElement(step.target)
    if (generation.current !== requestId) return

    if (!found) {
      runStep(allSteps, index + 1, requestId, closing)
      return
    }

    onNarrate(step.explanation)
    speak(step.explanation, undefined, () => {
      if (generation.current !== requestId) return
      clearAdvanceTimer()
      advanceTimer.current = setTimeout(() => {
        if (generation.current !== requestId) return
        runStep(allSteps, index + 1, requestId, closing)
      }, INTERRUPT_WINDOW_MS)
    })
  }

  function start(newSteps: TeachStep[], closing?: string) {
    clearAdvanceTimer()
    const requestId = ++generation.current
    setSteps(newSteps)
    setStatus('presenting')
    runStep(newSteps, 0, requestId, closing)
  }

  function interrupt() {
    generation.current += 1
    clearAdvanceTimer()
    if (status !== 'presenting') return
    stopSpeaking()
    setStatus('paused')
  }

  return { steps, currentIndex, status, start, interrupt }
}
