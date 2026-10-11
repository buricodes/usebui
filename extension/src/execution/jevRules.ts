import type { ExecutableAction } from '@/ai/buiAction'
import { FILLABLE_SELECTOR } from '@/browser/dom'
import { fingerprintOfRef, resolveByRef, toRef } from '@/browser/context/domTree'
import { wordsOf } from '@/lib/text'
import { observeOutcome } from '@/execution/outcome'
import { checkedByAction } from '@/execution/outcome/tripwires'
import type { DecideResult } from '@/services/decide'
import type { LastInteraction } from '@/session/lastInteraction'

import type { HistoryEntry, JevEndingDetail, JevLoopEnding, JevStepRecord } from './jevTypes'
import { actionTarget, isSameAction, setsValue } from './stepTypes'

const GOAL_PROBABILITY_THRESHOLD = 0.85
export const STUCK_PROBABILITY_THRESHOLD = 0.85
export const REPEAT_DONE_GOAL = 0.6
export const THIN_PAGE_CANDIDATES = 4
const MIN_ACTIONABLE_CONFIDENCE = 0.5
const CONFIDENT_TARGET_PROBABILITY = 0.9
const CONFIDENT_TARGET_MARGIN = 0.5
const BLOCKER_CONFIDENCE = 0.6
const STOPPING_BLOCKERS = new Set(['login', 'captcha', 'permission', 'validation_error'])
const AMBIGUOUS_TOP_PROBABILITY = 0.35
const AMBIGUOUS_MARGIN = 0.08
const MULTIPLE_ITEMS_CONFIDENCE = 0.6
const MIN_SHARED_WORD_CHARS = 3
const UNSURE_DONE_MARGIN = 0.15
const UNFINISHED_GOAL = 0.5
const CLEAR_STEP_CONFIDENCE = 0.7
const SURE_NOT_ACTIONABLE = 0.3
export const NO_TARGET = 'none'

type Ending = { ending: JevLoopEnding; detail?: JevEndingDetail }

export function goalScoreOf(decision: DecideResult): number {
  return decision.goalDone ?? decision.goalProbability
}

function doneScoreOf(decision: DecideResult): number {
  const goalScore = goalScoreOf(decision)
  return decision.action === 'done' ? Math.max(goalScore, decision.goalProbability) : goalScore
}

export function settleUnsureDone(decision: DecideResult): DecideResult {
  if (decision.action !== 'done' || goalScoreOf(decision) >= UNFINISHED_GOAL) return decision
  const scores = decision.actionProbabilities ?? {}
  const [runnerUp] = Object.entries(scores)
    .filter(([action]) => action !== 'done')
    .sort(([, a], [, b]) => b - a)
  if (!runnerUp || (scores.done ?? 1) - runnerUp[1] > UNSURE_DONE_MARGIN) return decision
  return { ...decision, action: runnerUp[0] as DecideResult['action'] }
}

function hasClearStep(decision: DecideResult): boolean {
  return (
    !!decision.target &&
    decision.target !== NO_TARGET &&
    decision.confidence >= CLEAR_STEP_CONFIDENCE &&
    decision.targetConfidence >= CLEAR_STEP_CONFIDENCE
  )
}

export function blockedEnding(decision: DecideResult): Ending | null {
  if (
    decision.blocker &&
    STOPPING_BLOCKERS.has(decision.blocker) &&
    (decision.blockerConfidence ?? 0) >= BLOCKER_CONFIDENCE
  ) {
    return { ending: 'blocked', detail: { blocker: decision.blocker } }
  }
  if (decision.action === 'done' || decision.isActionable >= MIN_ACTIONABLE_CONFIDENCE) return null
  if (decision.isActionable >= SURE_NOT_ACTIONABLE && hasClearStep(decision)) return null
  return { ending: 'not-actionable' }
}

export function doneEnding(
  decision: DecideResult,
  history: HistoryEntry[],
  steps: JevStepRecord[],
): Ending | null {
  const goalScore = goalScoreOf(decision)
  const claimsDone =
    decision.action === 'done' ||
    (goalScore >= GOAL_PROBABILITY_THRESHOLD && !isConfidentNewStep(decision, history))
  if (!claimsDone) return null
  if (!lastStepConfirmed(steps)) return { ending: 'unverified' }
  if (doneScoreOf(decision) < GOAL_PROBABILITY_THRESHOLD) return { ending: 'partly-done' }
  return { ending: decision.action === 'done' ? 'done' : 'goal-reached' }
}

export function targetEnding(decision: DecideResult): Ending | null {
  if (decision.target === NO_TARGET) return { ending: 'no-target' }
  const options = decision.target ? ambiguousOptions(decision) : null
  return options ? { ending: 'ambiguous', detail: { options } } : null
}

export function isTextField(target: string): boolean {
  const element = resolveByRef(toRef(target))
  return (
    !!element &&
    (element.matches(FILLABLE_SELECTOR) ||
      element.isContentEditable ||
      element instanceof HTMLSelectElement)
  )
}

export function lastStepConfirmed(steps: JevStepRecord[]): boolean {
  const last = steps.at(-1)
  if (!last) return true
  if (last.verification.targetFound === false) return false
  if (setsValue(last.action) && last.verification.fieldValueConfirmed === false) return false
  const fillsConfirmed = steps.every(
    (step) => !setsValue(step.action) || step.verification.fieldValueConfirmed !== false,
  )
  return fillsConfirmed && (last.changes.length > 0 || last.tripwires.length > 0)
}

function nameWords(label: string): Set<string> {
  return new Set(wordsOf(label.slice(label.indexOf(' ') + 1), MIN_SHARED_WORD_CHARS))
}

function shareNameWord(a: string, b: string): boolean {
  const words = nameWords(a)
  for (const word of nameWords(b)) if (words.has(word)) return true
  return false
}

function ambiguousOptions(decision: DecideResult): string[] | null {
  if ((decision.multipleItems ?? 0) >= MULTIPLE_ITEMS_CONFIDENCE) return null
  if (decision.stage === 'fields') return null
  const ranking = (decision.targetRanking ?? []).filter((choice) => choice.id !== NO_TARGET)
  const top = ranking[0]
  const second = ranking[1]
  if (!top || !second) return null
  if (top.label.split(' ')[0] !== second.label.split(' ')[0]) return null
  if (!shareNameWord(top.label, second.label)) return null
  const margin = top.probability - second.probability
  if (top.probability >= AMBIGUOUS_TOP_PROBABILITY && margin >= AMBIGUOUS_MARGIN) return null
  return [top.label, second.label]
}

export function trackTickedItem(ticked: Set<string>, ref: string, tripwires: string[]) {
  const checked = checkedByAction(tripwires)
  if (checked === undefined) return
  if (checked) ticked.add(ref)
  else ticked.delete(ref)
}

export function isRepeat(
  action: ExecutableAction,
  fingerprint: string | undefined,
  prior: HistoryEntry,
): boolean {
  if (isSameAction(action, prior.action)) return true
  if (!fingerprint || fingerprint !== prior.fingerprint || action.type !== prior.action.type) {
    return false
  }
  if (action.type === 'fill' && prior.action.type === 'fill')
    return action.target === prior.action.target
  return true
}

function isConfidentNewStep(decision: DecideResult, history: HistoryEntry[]): boolean {
  const ranking = decision.targetRanking
  if (
    decision.action === 'done' ||
    !decision.target ||
    decision.target === NO_TARGET ||
    !ranking ||
    ranking.length === 0
  ) {
    return false
  }
  const top = ranking[0]?.probability ?? 0
  const margin = top - (ranking[1]?.probability ?? 0)
  if (top < CONFIDENT_TARGET_PROBABILITY || margin < CONFIDENT_TARGET_MARGIN) return false
  const target = toRef(decision.target)
  const fingerprint = fingerprintOfRef(target)
  return !history.some((prior) => {
    const priorTarget = actionTarget(prior.action)
    return (
      (priorTarget !== undefined && toRef(priorTarget) === target) ||
      (fingerprint !== undefined && prior.fingerprint === fingerprint)
    )
  })
}

export function repeatedOutcome(
  action: ExecutableAction,
  lastInteraction: LastInteraction,
  readRelatedStatus: (target: string) => Promise<string | undefined>,
): Promise<boolean> {
  const outcome = observeOutcome(
    lastInteraction.action,
    lastInteraction.verification,
    lastInteraction.events,
  )
  if (!outcome.succeeded || outcome.confidence !== 'weak') return Promise.resolve(outcome.succeeded)
  const target = actionTarget(action)
  if (!target) return Promise.resolve(true)
  return readRelatedStatus(target).then((statusText) => !statusText)
}
