import type { TurnAction } from '@/ai/turnAction'
import type { PenTrace } from '@/annotation/renderAnnotations'
import { runAnnotation } from '@/annotation/runAnnotation'
import type { SpeechItem } from '@/services/speech/speechQueue'

import { rememberAnnotation } from './turnMemory'
import type { TurnActionContext } from './turnSession'
import type { DoingRun } from './useDoingLoop'

type DoingAction = Extract<TurnAction, { type: 'doing' }>

type AnnotationDeps = {
  controllerRef: { current: AbortController | null }
  enqueueSpeech: (item: SpeechItem) => void
  onTrace?: PenTrace
}

export function startTurnAnnotation(goal: string, turn: TurnActionContext, deps: AnnotationDeps) {
  deps.controllerRef.current?.abort()
  const controller = new AbortController()
  deps.controllerRef.current = controller
  runAnnotation({
    question: goal,
    enqueueSpeech: deps.enqueueSpeech,
    onDone: (narration) => void rememberAnnotation(turn, narration),
    onTrace: deps.onTrace,
    signal: controller.signal,
  })
}

export function doingRunFor(
  action: DoingAction,
  turn: TurnActionContext,
  fromFollowUp: boolean,
): DoingRun {
  return {
    taskId: turn.turnId,
    goal: action.goal,
    userWords: turn.transcript,
    values: action.values,
    finalAction: action.finalAction,
    mode: action.mode,
    answerAfter: fromFollowUp ? undefined : action.answerAfter,
    fromFollowUp,
    memoryReady: turn.memorySaved,
  }
}
