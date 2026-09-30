import type { ExecutableAction } from '@/ai/buiAction'
import { getBrowserContext } from '@/browser/context'
import {
  buildContextSnapshot,
  describeRefTarget,
  elementAtPoint,
  fingerprintOfRef,
  refForElement,
  resolveByRef,
  toRef,
} from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import {
  diffContextSnapshots,
  findFocusRefs,
  formatChangesForModel,
} from '@/browser/context/diffContext'
import type { ContextChange } from '@/browser/context/diffContext'
import type { BackendResult } from '@/lib/backendError'
import { truncate } from '@/lib/text'
import { diffTripwires, expandedByAction, readTripwires } from '@/observation/tripwires'
import type { TripwireState } from '@/observation/tripwires'
import { requestNextAction } from '@/services/decide'
import type { DecideResult } from '@/services/decide'
import { requestLocate } from '@/services/locate/locateClient'
import type { LocateResult } from '@/services/locate/protocol'
import { traceJev } from '@/services/trace/traceClient'
import type { LastInteraction } from '@/session/lastInteraction'
import { buildCheckpoint } from '@/session/taskState'
import type { TaskState } from '@/session/taskState'
import { waitForSettle } from '@/verification/waitForSettle'

import { buildJevAction } from './buildJevAction'
import { describeJevStep } from './jevOutcome'
import { jevLive } from './jevLive'
import {
  blockedEnding,
  doneEnding,
  goalScoreOf,
  isRepeat,
  isTextField,
  lastStepConfirmed,
  repeatedOutcome,
  REPEAT_DONE_GOAL,
  STUCK_PROBABILITY_THRESHOLD,
  targetEnding,
  THIN_PAGE_CANDIDATES,
  trackTickedItem,
} from './jevRules'
import { actionText, endText, resultText, startText } from './jevTraceText'
import type {
  HistoryEntry,
  JevEndingDetail,
  JevLoopEnding,
  JevLoopOutcome,
  JevLoopParams,
  JevStepRecord,
} from './jevTypes'
import { checkAction, confirmFinalAction } from './safetyGate'
import { actionTarget, MAX_ITERATIONS } from './stepTypes'
import type { StepResult } from './stepTypes'

const MAX_LABEL_CHARS = 60
const MAX_RECOVERY_ATTEMPTS = 2
const MAX_VISION_USES = 2
const RECOVERY_SCROLL_SHARE = 0.8
const ACTIONABLE_SELECTOR =
  'a[href], button, input, textarea, select, [contenteditable="true"], [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="row"], [role="textbox"]'
const LATE_CHANGE_PREFIX = 'after the previous step settled, '
const LIVE_NOTE_EVENTS = new Set(['vision', 'field retry'])

function labelFor(target: string): string {
  return truncate(describeRefTarget(toRef(target)), MAX_LABEL_CHARS)
}

function uncappedSnapshot(): { snapshot: ContextSnapshot; ms: number } {
  const startedAt = performance.now()
  const snapshot = buildContextSnapshot({ capLeaves: false })
  return { snapshot, ms: performance.now() - startedAt }
}

function elementAtScreenshotPoint(located: LocateResult): HTMLElement | null {
  const hit = elementAtPoint(
    located.x * (window.innerWidth / located.width),
    located.y * (window.innerHeight / located.height),
  )
  const actionable = hit?.closest(ACTIONABLE_SELECTOR)
  return actionable instanceof HTMLElement ? actionable : hit
}

function visionDecision(located: LocateResult, ref: string, label: string): DecideResult {
  return {
    isActionable: 1,
    action: located.action === 'type' ? 'fill' : 'click',
    target: ref,
    confidence: 1,
    goalProbability: 0,
    stuckProbability: 0,
    goalDone: 0,
    lastStepOk: -1,
    multipleItems: 0,
    candidateCount: 1,
    targetRanking: [{ id: ref, label, probability: 1 }],
  }
}

type Observation = {
  after: ContextSnapshot
  changes: ContextChange[]
  tripwires: string[]
  settleMs: number
  snapshotMs: number
  path: JevStepRecord['path']
}

async function observeStep(
  before: ContextSnapshot,
  wiresBefore: TripwireState,
  actedElement: HTMLElement | null,
  result: StepResult,
  signal: AbortSignal,
): Promise<Observation | null> {
  let after = uncappedSnapshot()
  const observation: Observation = {
    after: after.snapshot,
    changes: diffContextSnapshots(before, after.snapshot),
    tripwires: diffTripwires(wiresBefore, readTripwires(actedElement)),
    settleMs: result.settle.waitedMs,
    snapshotMs: after.ms,
    path: 'fast',
  }
  if (observation.changes.length > 0) return observation

  const extra = await waitForSettle(window.location.href)
  if (signal.aborted) return null
  after = uncappedSnapshot()
  return {
    after: after.snapshot,
    changes: diffContextSnapshots(before, after.snapshot),
    tripwires: diffTripwires(wiresBefore, readTripwires(actedElement)),
    settleMs: observation.settleMs + extra.waitedMs,
    snapshotMs: observation.snapshotMs + after.ms,
    path: 'slow',
  }
}

export async function runJevContinuationLoop(params: JevLoopParams): Promise<JevLoopOutcome> {
  const { taskId, userRequest, executeStep, onStep, readRelatedStatus, signal } = params
  const startedAt = performance.now()
  let lastInteraction: LastInteraction | undefined = params.lastInteraction
  let finalDecision: DecideResult | null = null
  let previousSnapshot: ContextSnapshot | null = null
  let focusRefs: string[] = []
  const history: HistoryEntry[] = []
  if (params.lastInteraction) history.push({ action: params.lastInteraction.action })
  const steps: JevStepRecord[] = []
  const tickedItems = new Set<string>()
  let retriedForField = false
  let recoveryAttempts = 0
  let visionUses = 0
  let pendingVision: DecideResult | null = null
  const allowedFinalAction = confirmFinalAction(params.finalAction, params.userWords)

  function trace(event: string, text: string) {
    traceJev(taskId, event, text)
    if (event.startsWith('recovery') || LIVE_NOTE_EVENTS.has(event)) {
      jevLive.note(`${event}: ${text.split('.')[0]}`)
    }
  }

  function end(ending: JevLoopEnding, detail?: JevEndingDetail): JevLoopOutcome {
    const totalMs = Math.round(performance.now() - startedAt)
    jevLive.end(ending)
    trace('end', endText(ending, detail, steps, totalMs))
    return { ending, detail, goal: userRequest, steps, lastInteraction, finalDecision, totalMs }
  }

  async function visionStep(reason: string): Promise<boolean> {
    if (visionUses >= MAX_VISION_USES || signal.aborted) return false
    visionUses += 1
    const located = await requestLocate(userRequest, params.userWords, steps.map(describeJevStep))
    if (!located || signal.aborted) {
      trace('vision', `${reason}: vision found nothing to act on`)
      return false
    }
    const element = elementAtScreenshotPoint(located)
    if (!element) {
      trace(
        'vision',
        `${reason}: vision pointed at (${located.x}, ${located.y}) but no element was there`,
      )
      return false
    }
    const ref = refForElement(element)
    const label = located.label ?? labelFor(ref)
    trace(
      'vision',
      `${reason}: ${located.action ?? 'click'} "${label}" at (${located.x}, ${located.y}) of ${located.width}x${located.height}, element ${element.tagName.toLowerCase()} given ${ref}. Next step uses this instead of Jev.`,
    )
    pendingVision = visionDecision(located, ref, label)
    return true
  }

  async function recover(reason: string): Promise<boolean> {
    if (recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) return false
    recoveryAttempts += 1
    const scrolls = recoveryAttempts === MAX_RECOVERY_ATTEMPTS
    if (scrolls) {
      window.scrollBy({
        top: Math.round(window.innerHeight * RECOVERY_SCROLL_SHARE),
        behavior: 'smooth',
      })
    }
    trace(
      `recovery ${recoveryAttempts}`,
      `${reason}. ${scrolls ? 'Scrolled down 80% and waiting' : 'Waiting for the page to settle'}, then deciding again.`,
    )
    await waitForSettle(window.location.href)
    return !signal.aborted
  }

  function decide(): Promise<BackendResult<DecideResult>> {
    const vision = pendingVision
    pendingVision = null
    if (vision) return Promise.resolve({ ok: true, data: vision })
    return requestNextAction({
      context: getBrowserContext(),
      userRequest,
      lastInteraction,
      focusRefs,
      userWords: params.userWords,
      selectedRefs: Array.from(tickedItems),
      taskId,
    })
  }

  function checkpoint(iteration: number, action: ExecutableAction): TaskState {
    return buildCheckpoint({
      taskId,
      userRequest,
      lastInteraction,
      iterationCount: iteration,
      userWords: params.userWords,
      values: params.values,
      finalAction: params.finalAction,
      mode: params.mode,
      pendingAction: action,
      resumeAnyHost: action.type === 'search',
      rescued: params.rescued,
    })
  }

  jevLive.start(taskId, userRequest, params.userWords ?? '')
  trace('start', startText(params, allowedFinalAction))

  for (let iteration = params.startIteration ?? 0; iteration < MAX_ITERATIONS; iteration++) {
    if (signal.aborted) return end('aborted')

    const decideStartedAt = performance.now()
    const fromVision = pendingVision !== null
    const decided = await decide()
    if (signal.aborted) return end('aborted')
    if (!decided.ok) return end('request-failed', { error: decided.error })
    const decision = decided.data
    const decideMs = Math.round(performance.now() - decideStartedAt)
    finalDecision = decision
    jevLive.decided(decision)

    const blocked = blockedEnding(decision)
    if (blocked) return end(blocked.ending, blocked.detail)
    if (
      !fromVision &&
      decision.action !== 'done' &&
      (decision.candidateCount ?? THIN_PAGE_CANDIDATES) < THIN_PAGE_CANDIDATES &&
      (await visionStep('almost nothing on the page to choose from'))
    ) {
      continue
    }
    const done = doneEnding(decision, history, steps)
    if (done) return end(done.ending)
    if (decision.stuckProbability >= STUCK_PROBABILITY_THRESHOLD) {
      if (await recover('stuck score high')) continue
      if (await visionStep('stuck after recovery')) continue
      return end('stuck')
    }
    const targetStop = targetEnding(decision)
    if (targetStop) return end(targetStop.ending, targetStop.detail)

    if (decision.action === 'fill' && decision.target && !isTextField(decision.target)) {
      if (!retriedForField) {
        retriedForField = true
        trace(
          'field retry',
          `Jev chose to type into ${decision.target}, which is not a text field. Waiting for the page to settle and deciding again.`,
        )
        await waitForSettle(window.location.href)
        continue
      }
      if (await visionStep('no text field to type into')) continue
      return end('no-field')
    }

    const valueStartedAt = performance.now()
    const built = await buildJevAction(decision, params)
    const valueMs = Math.round(performance.now() - valueStartedAt)
    if (signal.aborted) return end('aborted')
    if (!built.ok) return end('request-failed', { error: built.error })
    const action = built.data
    if (!action) {
      if (await recover('no action could be built')) continue
      if (await visionStep('no action after recovery')) continue
      return end('no-action')
    }

    const target = actionTarget(action)
    const fingerprint = target ? fingerprintOfRef(toRef(target)) : undefined
    if (lastInteraction && history.some((prior) => isRepeat(action, fingerprint, prior))) {
      const succeeded = await repeatedOutcome(action, lastInteraction, readRelatedStatus)
      if (succeeded && goalScoreOf(decision) >= REPEAT_DONE_GOAL && lastStepConfirmed(steps)) {
        return end('repeated-done')
      }
      if (await recover('repeated a step that did not work')) continue
      if (await visionStep('repeating after recovery')) continue
      return end('repeated-stuck')
    }

    const targetLabel = target ? labelFor(target) : undefined
    const actedElement = target ? resolveByRef(toRef(target)) : null
    const verdict = checkAction(action, actedElement)
    const finalAllowed =
      verdict.kind === 'final' && verdict.verb === allowedFinalAction && params.mode !== 'demo'
    jevLive.acting({
      index: iteration,
      action: action.type,
      targetLabel,
      value:
        action.type === 'fill' ? action.value : action.type === 'search' ? action.query : undefined,
      fromVision,
      gate:
        verdict.kind === 'final'
          ? `${verdict.verb}${finalAllowed ? ' allowed' : ' stopped'}`
          : verdict.kind,
    })
    trace(
      'action',
      actionText(action, fromVision, target, targetLabel, !!actedElement, verdict, finalAllowed),
    )
    if (verdict.kind === 'blocked') {
      return end('refused', { label: verdict.label, reason: verdict.reason })
    }
    if (verdict.kind === 'final' && params.mode === 'demo') {
      return end('demo-stopped', { label: verdict.label, verb: verdict.verb })
    }
    if (verdict.kind === 'final' && allowedFinalAction !== verdict.verb) {
      return end('needs-consent', { label: verdict.label, verb: verdict.verb })
    }

    const task = checkpoint(iteration, action)
    params.onCheckpoint?.(task)

    const before = uncappedSnapshot()
    const lateChanges = previousSnapshot
      ? diffContextSnapshots(previousSnapshot, before.snapshot)
      : []
    const wiresBefore = readTripwires(actedElement)

    const actStartedAt = performance.now()
    let result: StepResult
    try {
      result = await executeStep(action, task)
    } catch (error) {
      console.error('[jev] executeStep threw', error)
      return end(signal.aborted ? 'aborted' : 'error')
    }
    const actMs = Math.round(performance.now() - actStartedAt)
    if (signal.aborted) return end('aborted')

    const observed = await observeStep(before.snapshot, wiresBefore, actedElement, result, signal)
    if (!observed) return end('aborted')
    const { changes, tripwires, path } = observed

    const changeLines = [
      ...formatChangesForModel(changes),
      ...formatChangesForModel(lateChanges).map((line) => LATE_CHANGE_PREFIX + line),
    ]
    const { verification, events } = result
    steps.push({
      index: iteration,
      action,
      targetLabel,
      verification,
      events,
      changes: changeLines,
      tripwires,
      path,
    })
    jevLive.result(changeLines, tripwires, path, actMs)
    trace(
      'result',
      resultText(
        verification,
        events,
        path,
        {
          decideMs,
          valueMs,
          actMs,
          settleMs: observed.settleMs,
          snapshotMs: before.ms + observed.snapshotMs,
        },
        changeLines,
        tripwires,
      ),
    )
    onStep({ action, verification, events })

    lastInteraction = {
      userRequest,
      action,
      verification,
      events,
      contextChanges: changeLines,
      tripwires,
      expected: decision.expected,
    }
    if (decision.stage === 'controls' && lastStepConfirmed(steps)) return end('done')
    history.push({ action, fingerprint })
    if (target) trackTickedItem(tickedItems, toRef(target), tripwires)
    previousSnapshot = observed.after
    focusRefs = findFocusRefs(changes, expandedByAction(tripwires))
  }

  return end(signal.aborted ? 'aborted' : 'capped')
}
