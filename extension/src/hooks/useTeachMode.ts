import { useEffect, useRef, useState } from 'react'

import type { TeachStep } from '@/ai/buiAction'
import { TEACH_STEP_ADVANCE_DELAY_MS } from '@/const/voice'
import { clearTeachState, saveTeachState } from '@/services/teach/teachClient'
import type { TeachState } from '@/session/teachState'

export type TeachStatus = 'presenting' | 'paused' | 'done'

type TeachModeDeps = {
  onPointToElement: (target: string) => Promise<boolean>
  onHighlightElement: (target: string) => Promise<boolean>
  onDemonstrateClick: (target: string) => Promise<boolean>
  speak: (text: string, onStart?: () => void, onEnd?: () => void) => void
  stopSpeaking: () => void
  onNarrate: (text: string) => void
}

export function useTeachMode({
  onPointToElement,
  onHighlightElement,
  onDemonstrateClick,
  speak,
  stopSpeaking,
  onNarrate,
}: TeachModeDeps) {
  const [steps, setSteps] = useState<TeachStep[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [status, setStatus] = useState<TeachStatus>('done')
  const generation = useRef(0)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasSession = useRef(false)

  useEffect(() => {
    if (!hasSession.current) return
    if (status === 'done') {
      clearTeachState()
      return
    }
    saveTeachState({
      steps,
      currentIndex,
      status,
      hostname: window.location.hostname,
      updatedAt: Date.now(),
    })
  }, [steps, currentIndex, status])

  function clearAdvanceTimer() {
    if (advanceTimer.current === null) return
    clearTimeout(advanceTimer.current)
    advanceTimer.current = null
  }

  function performStepAction(step: TeachStep): Promise<boolean> {
    if (!step.target) return Promise.resolve(true)

    switch (step.type) {
      case 'move':
        return onPointToElement(step.target)
      case 'highlight':
        return onHighlightElement(step.target)
      case 'click':
        return onDemonstrateClick(step.target)
      case 'message':
        return Promise.resolve(true)
    }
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

    // INFO: the action (cursor move/click/highlight) and narration fire together, not
    // sequentially — narration used to only start once the visual settled, backend now phrases
    // explanations as in-the-moment commentary ("Clicking Compose now") to match.
    let advanced = false
    function advanceOnce() {
      if (advanced) return
      advanced = true
      runStep(allSteps, index + 1, requestId, closing)
    }

    const actionPromise = performStepAction(step)

    onNarrate(step.explanation)
    speak(step.explanation, undefined, () => {
      if (generation.current !== requestId) return
      clearAdvanceTimer()
      advanceTimer.current = setTimeout(() => {
        if (generation.current !== requestId) return
        advanceOnce()
      }, TEACH_STEP_ADVANCE_DELAY_MS)
    })

    const found = await actionPromise
    if (generation.current !== requestId) return
    if (!found) {
      stopSpeaking()
      clearAdvanceTimer()
      advanceOnce()
    }
  }

  async function start(newSteps: TeachStep[], closing?: string) {
    hasSession.current = true
    clearAdvanceTimer()
    const requestId = ++generation.current
    setSteps(newSteps)
    setStatus('presenting')
    runStep(newSteps, 0, requestId, closing)
  }

  function restore(saved: TeachState) {
    hasSession.current = true
    generation.current += 1
    clearAdvanceTimer()
    setSteps(saved.steps)
    setCurrentIndex(saved.currentIndex)
    setStatus(saved.status)
  }

  function interrupt() {
    generation.current += 1
    clearAdvanceTimer()
    if (status !== 'presenting') return
    stopSpeaking()
    setStatus('paused')
  }

  return { steps, currentIndex, status, start, interrupt, restore }
}
