import { streamAnnotation } from '@/services/annotate'
import type { SpeechItem } from '@/services/tts'
import type { AnnotateStep, CaptureMetadata } from '@/types/annotation'
import { base64ToArrayBuffer } from '@/utils/audioEncoding'

import { getBrowserContext } from '@/browser/context'

import { showCaptureGlow } from './captureGlow'
import { canReuseCapture, captureSignature, rememberCapture } from './captureReuse'
import { loadHandFont } from './handFont'
import { clearAnnotations, prepareAnnotations } from './renderAnnotations'
import type { AnnotationSet, PenTrace } from './renderAnnotations'

const ANNOTATE_FAILED_LINE =
  "Hmm, I couldn't get a proper look at the page just then. Mind asking again?"

type RunAnnotationOptions = {
  question: string
  enqueueSpeech: (item: SpeechItem) => void
  onNarrate: (text: string) => void
  onTrace?: PenTrace
  signal: AbortSignal
}

export function runAnnotation({
  question,
  enqueueSpeech,
  onNarrate,
  onTrace,
  signal,
}: RunAnnotationOptions) {
  clearAnnotations()
  const fontReady = loadHandFont()
  let set: AnnotationSet | null = null
  let stepsReceived = 0
  let stepsFinished = 0
  let totalSteps: number | null = null
  let queue = Promise.resolve()

  signal.addEventListener('abort', () => set?.dismiss(), { once: true })

  function stepFinished() {
    stepsFinished++
    if (totalSteps !== null && stepsFinished >= totalSteps) set?.finish()
  }

  function fail() {
    set?.dismiss()
    onNarrate(ANNOTATE_FAILED_LINE)
    enqueueSpeech({ id: crypto.randomUUID(), text: ANNOTATE_FAILED_LINE })
  }

  function playStep(step: AnnotateStep) {
    if (!set || signal.aborted) return
    set.add(step.annotations)
    if (step.text) onNarrate(step.text)
    const draw = () => set?.drawCue(step.index)
    enqueueSpeech({
      id: crypto.randomUUID(),
      text: step.text,
      audio: step.b64 ? base64ToArrayBuffer(step.b64) : undefined,
      onStart: draw,
      onEnd: stepFinished,
      onError: () => {
        draw()
        stepFinished()
      },
    })
  }

  const signature = captureSignature(getBrowserContext())
  const reuseCapture = canReuseCapture(signature)

  streamAnnotation(
    question,
    { context: JSON.stringify(signature.context), reuseCapture },
    (event, data) => {
      queue = queue.then(async () => {
        if (signal.aborted) return
        if (event === 'capture') {
          const capture = data as CaptureMetadata
          if (!capture.reused) {
            rememberCapture(signature)
            showCaptureGlow()
          }
          await fontReady
          set = prepareAnnotations(capture, onTrace)
        } else if (event === 'step') {
          stepsReceived++
          playStep(data as AnnotateStep)
        } else if (event === 'done') {
          totalSteps = stepsReceived
          if (stepsFinished >= totalSteps) set?.finish()
        } else if (event === 'error') {
          if (stepsReceived === 0) fail()
          else {
            totalSteps = stepsReceived
            if (stepsFinished >= totalSteps) set?.finish()
          }
        }
      })
    },
    signal,
  )
}
