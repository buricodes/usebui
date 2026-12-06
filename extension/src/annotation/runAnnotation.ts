import type { AnnotateEvent } from '@/services/annotate/annotateEvents'
import { errorFromCaught, isNonFatalStageError, isVoiceOutage } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { showErrorNotice } from '@/lib/errorNotice'
import { streamAnnotation } from '@/services/annotate'
import type { SpeechItem } from '@/services/speech'
import type { AnnotateStepEvent } from '@/types/annotation'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { getBrowserContext } from '@/browser/context'

import { showCaptureGlow } from './captureGlow'
import { bringRefIntoView, refsNamedIn } from '@/browser/actions/bringIntoView'

import { canReuseCapture, captureSignature, rememberCapture } from './captureReuse'
import { loadHandFont } from './handFont'
import { prepareScreenForCapture } from '@/browser/dom'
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

async function prepareCapture(question: string) {
  await bringRefIntoView(refsNamedIn(question))
  const signature = captureSignature(getBrowserContext())
  const restoreKept = await hideKeptForCapture()
  const restoreScreen = await prepareScreenForCapture()
  return {
    signature,
    restoreKept: () => {
      restoreScreen()
      restoreKept()
    },
  }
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

  function playStep(step: AnnotateStepEvent) {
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

  let signature = captureSignature(getBrowserContext())
  void prepareCapture(question).then((prepared) => {
    signature = prepared.signature
    if (signal.aborted) return prepared.restoreKept()
    startStream(prepared.restoreKept, canReuseCapture(signature))
  })

  function startStream(restoreKept: () => void, reuseCapture: boolean) {
    signal.addEventListener('abort', restoreKept, { once: true })
    streamAnnotation(
      question,
      { context: signature.context, reuseCapture },
      (event) => {
        queue = queue
          .then(() => handleEvent(event, restoreKept))
          .catch((error) => {
            if (event.event === 'step') return stepFinished()
            restoreKept()
            fail(errorFromCaught('internal', error))
            report()
          })
      },
      signal,
    )
  }

  async function handleEvent({ event, data }: AnnotateEvent, restoreKept: () => void) {
    if (signal.aborted) return
    if (event === 'capture') {
      restoreKept()
      const capture = data
      if (!capture.reused) {
        rememberCapture(signature)
        showCaptureGlow()
      }
      await fontReady
      set = prepareAnnotations(capture, onTrace)
    } else if (event === 'step') {
      stepsReceived++
      playStep(data)
    } else if (event === 'done') {
      restoreKept()
      totalSteps = stepsReceived
      if (stepsFinished >= totalSteps) set?.finish()
      report()
    } else if (event === 'error' && isNonFatalStageError(data)) {
      showErrorNotice(data, narration.join(' '))
    } else if (event === 'error') {
      restoreKept()
      const error = data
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
