import {
  errorFromCaught,
  isNonFatalStageError,
  isVoiceOutage,
  parseBackendError,
} from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { showErrorNotice } from '@/lib/errorNotice'
import { streamAnnotation } from '@/services/annotate'
import type { SpeechItem } from '@/services/tts'
import type { AnnotateStep, CaptureMetadata } from '@/types/annotation'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'

import { getBrowserContext } from '@/browser/context'

import { showCaptureGlow } from './captureGlow'
import { canReuseCapture, captureSignature, rememberCapture } from './captureReuse'
import { loadHandFont } from './handFont'
import { hideKeptForCapture, prepareAnnotations, releaseUnkept } from './renderAnnotations'
import type { AnnotationSet, PenTrace } from './renderAnnotations'

const ANNOTATE_FAILED_LINE =
  "Hmm, I couldn't get a proper look at the page just then. Mind asking again?"

type RunAnnotationOptions = {
  question: string
  enqueueSpeech: (item: SpeechItem) => void
  onDone?: (narration: string[]) => void
  onTrace?: PenTrace
  signal: AbortSignal
}

export function runAnnotation({
  question,
  enqueueSpeech,
  onDone,
  onTrace,
  signal,
}: RunAnnotationOptions) {
  releaseUnkept()
  const fontReady = loadHandFont()
  let set: AnnotationSet | null = null
  let stepsReceived = 0
  let stepsFinished = 0
  let totalSteps: number | null = null
  let queue = Promise.resolve()
  const narration: string[] = []
  let reported = false

  function report() {
    if (reported) return
    reported = true
    onDone?.(narration)
  }

  signal.addEventListener('abort', () => set?.dismiss(), { once: true })

  function stepFinished() {
    stepsFinished++
    if (totalSteps !== null && stepsFinished >= totalSteps) set?.finish()
  }

  function fail(error: BackendError) {
    set?.dismiss()
    const line = error.reason === 'internal' ? ANNOTATE_FAILED_LINE : error.message
    showErrorNotice(error)
    if (!isVoiceOutage(error)) enqueueSpeech({ id: crypto.randomUUID(), text: line })
  }

  function playStep(step: AnnotateStep) {
    if (!set || signal.aborted) return
    if (step.keep) set.keep()
    set.add(step.annotations)
    if (step.text) narration.push(step.text)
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

  void hideKeptForCapture().then((restoreKept) => {
    if (signal.aborted) {
      restoreKept()
      return
    }
    startStream(restoreKept)
  })

  function startStream(restoreKept: () => void) {
    signal.addEventListener('abort', restoreKept, { once: true })
    streamAnnotation(
      question,
      { context: JSON.stringify(signature.context), reuseCapture },
      (event, data) => {
        queue = queue
          .then(() => handleEvent(event, data, restoreKept))
          .catch((error) => {
            if (event === 'step') return stepFinished()
            restoreKept()
            fail(errorFromCaught('internal', error))
            report()
          })
      },
      signal,
    )
  }

  async function handleEvent(event: string, data: unknown, restoreKept: () => void) {
    if (signal.aborted) return
    if (event === 'capture') {
      restoreKept()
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
      restoreKept()
      totalSteps = stepsReceived
      if (stepsFinished >= totalSteps) set?.finish()
      report()
    } else if (event === 'error' && isNonFatalStageError(data)) {
      showErrorNotice(parseBackendError(data), narration.join(' '))
    } else if (event === 'error') {
      restoreKept()
      const error = parseBackendError(data)
      if (stepsReceived === 0) fail(error)
      else {
        showErrorNotice(error)
        totalSteps = stepsReceived
        if (stepsFinished >= totalSteps) set?.finish()
      }
      report()
    }
  }
}
