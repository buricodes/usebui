import type { ExecutableAction } from '@/ai/buiAction'
import { FILLABLE_SELECTOR } from '@/browser/dom'
import { fingerprintOfRef, resolveByRef, toRef } from '@/browser/context/domTree'
import { observeOutcome } from '@/execution/outcome'
import { checkedByAction } from '@/execution/outcome/tripwires'
import type { DecideResult } from '@/services/decide'
import type { LastInteraction } from '@/session/lastInteraction'

import type { HistoryEntry, JevEndingDetail, JevLoopEnding, JevStepRecord } from './jevTypes'
import { actionTarget, isSameAction, setsValue } from './stepTypes'

const GOAL_PROBABILITY_THRESHOLD = 0.85
export const STUCK_PROBABILITY_THRESHOLD = 0.85
export const REPEAT_DONE_GOAL = 0.6
const MIN_ACTIONABLE_CONFIDENCE = 0.5
const CONFIDENT_TARGET_PROBABILITY = 0.9
const CONFIDENT_TARGET_MARGIN = 0.5
const BLOCKER_CONFIDENCE = 0.6
const STOPPING_BLOCKERS = new Set(['login', 'captcha', 'permission', 'validation_error'])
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
  return { ending: 'not-actionable', detail: decision.note ? { note: decision.note } : undefined }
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
  return decision.target === NO_TARGET ? { ending: 'no-target' } : null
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
