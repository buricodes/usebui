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
import { diffTripwires, expandedByAction, readTripwires } from '@/execution/outcome/tripwires'
import type { TripwireState } from '@/execution/outcome/tripwires'
import { requestNextAction } from '@/services/decide'
import type { DecideResult } from '@/services/decide'
import { requestLocate } from '@/services/locate/locateClient'
import type { LocateResult } from '@/services/locate/protocol'
import { traceJev } from '@/services/trace/traceClient'
import type { LastInteraction } from '@/session/lastInteraction'
import { buildCheckpoint } from '@/session/doingTask'
import type { DoingTask } from '@/session/doingTask'
import { waitForSettle } from '@/verification/waitForSettle'

import { buildJevAction } from './buildJevAction'
import { describeJevStep } from './jevSummary'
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
    targetConfidence: 1,
    focused: false,
    blockerConfidence: 0,
    latencyMs: 0,
    costUsd: 0,
    inputTokens: 0,
  }
}

type StepObservation = {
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
): Promise<StepObservation | null> {
  let after = uncappedSnapshot()
  const observation: StepObservation = {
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

const NEXT = 'next'

type IterationResult = JevLoopOutcome | typeof NEXT

class JevRun {
  private readonly startedAt = performance.now()
  private lastInteraction: LastInteraction | undefined
  private finalDecision: DecideResult | null = null
  private previousSnapshot: ContextSnapshot | null = null
  private focusRefs: string[] = []
  private readonly history: HistoryEntry[] = []
  private readonly steps: JevStepRecord[] = []
  private readonly tickedItems = new Set<string>()
  private retriedForField = false
  private recoveryAttempts = 0
  private visionUses = 0
  private pendingVision: DecideResult | null = null
  private readonly allowedFinalAction: ReturnType<typeof confirmFinalAction>

  constructor(private readonly params: JevLoopParams) {
    this.lastInteraction = params.lastInteraction
    if (params.lastInteraction) this.history.push({ action: params.lastInteraction.action })
    this.allowedFinalAction = confirmFinalAction(params.finalAction, params.userWords)
  }

  private get signal() {
    return this.params.signal
  }

  start() {
    jevLive.start(this.params.taskId, this.params.userRequest, this.params.userWords ?? '')
    this.trace('start', startText(this.params, this.allowedFinalAction))
  }

  trace(event: string, text: string) {
    traceJev(this.params.taskId, event, text)
    if (event.startsWith('recovery') || LIVE_NOTE_EVENTS.has(event)) {
      jevLive.note(`${event}: ${text.split('.')[0]}`)
    }
  }

  end(ending: JevLoopEnding, detail?: JevEndingDetail): JevLoopOutcome {
    const totalMs = Math.round(performance.now() - this.startedAt)
    jevLive.end(ending)
    this.trace('end', endText(ending, detail, this.steps, totalMs))
    return {
      ending,
      detail,
      goal: this.params.userRequest,
      steps: this.steps,
      lastInteraction: this.lastInteraction,
      finalDecision: this.finalDecision,
      totalMs,
    }
  }

  private async visionStep(reason: string): Promise<boolean> {
    if (this.visionUses >= MAX_VISION_USES || this.signal.aborted) return false
    this.visionUses += 1
    const located = await requestLocate(
      this.params.userRequest,
      this.params.userWords,
      this.steps.map(describeJevStep),
    )
    if (!located || this.signal.aborted) {
      this.trace('vision', `${reason}: vision found nothing to act on`)
      return false
    }
    const element = elementAtScreenshotPoint(located)
    if (!element) {
      this.trace(
        'vision',
        `${reason}: vision pointed at (${located.x}, ${located.y}) but no element was there`,
      )
      return false
    }
    const ref = refForElement(element)
    const label = located.label ?? labelFor(ref)
    this.trace(
      'vision',
      `${reason}: ${located.action ?? 'click'} "${label}" at (${located.x}, ${located.y}) of ${located.width}x${located.height}, element ${element.tagName.toLowerCase()} given ${ref}. Next step uses this instead of Jev.`,
    )
    this.pendingVision = visionDecision(located, ref, label)
    return true
  }

  private async recover(reason: string): Promise<boolean> {
    if (this.recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) return false
    this.recoveryAttempts += 1
    const scrolls = this.recoveryAttempts === MAX_RECOVERY_ATTEMPTS
    if (scrolls) {
      window.scrollBy({
        top: Math.round(window.innerHeight * RECOVERY_SCROLL_SHARE),
        behavior: 'smooth',
      })
    }
    this.trace(
      `recovery ${this.recoveryAttempts}`,
      `${reason}. ${scrolls ? 'Scrolled down 80% and waiting' : 'Waiting for the page to settle'}, then deciding again.`,
    )
    await waitForSettle(window.location.href)
    return !this.signal.aborted
  }

  private async escalate(
    reason: string,
    visionReason: string,
    ending: JevLoopEnding,
  ): Promise<IterationResult> {
    if (await this.recover(reason)) return NEXT
    if (await this.visionStep(visionReason)) return NEXT
    return this.end(ending)
  }

  private decide(): Promise<BackendResult<DecideResult>> {
    const vision = this.pendingVision
    this.pendingVision = null
    if (vision) return Promise.resolve({ ok: true, data: vision })
    return requestNextAction({
      context: getBrowserContext(),
      userRequest: this.params.userRequest,
      lastInteraction: this.lastInteraction,
      focusRefs: this.focusRefs,
      userWords: this.params.userWords,
      selectedRefs: Array.from(this.tickedItems),
      taskId: this.params.taskId,
    })
  }

  private checkpoint(iteration: number, action: ExecutableAction): DoingTask {
    const { params } = this
    return buildCheckpoint({
      taskId: params.taskId,
      userRequest: params.userRequest,
      lastInteraction: this.lastInteraction,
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

  async iteration(iteration: number): Promise<IterationResult> {
    if (this.signal.aborted) return this.end('aborted')

    const decideStartedAt = performance.now()
    const fromVision = this.pendingVision !== null
    const decided = await this.decide()
    if (this.signal.aborted) return this.end('aborted')
    if (!decided.ok) return this.end('request-failed', { error: decided.error })
    const decision = decided.data
    const decideMs = Math.round(performance.now() - decideStartedAt)
    this.finalDecision = decision
    jevLive.decided(decision)

    const stop = await this.checkDecision(decision, fromVision)
    if (stop) return stop

    const valueStartedAt = performance.now()
    const built = await buildJevAction(decision, this.params)
    const valueMs = Math.round(performance.now() - valueStartedAt)
    if (this.signal.aborted) return this.end('aborted')
    if (!built.ok) return this.end('request-failed', { error: built.error })
    const action = built.data
    if (!action) {
      return this.escalate('no action could be built', 'no action after recovery', 'no-action')
    }

    const target = actionTarget(action)
    const fingerprint = target ? fingerprintOfRef(toRef(target)) : undefined
    if (
      this.lastInteraction &&
      this.history.some((prior) => isRepeat(action, fingerprint, prior))
    ) {
      return this.handleRepeat(action, decision)
    }

    const targetLabel = target ? labelFor(target) : undefined
    const actedElement = target ? resolveByRef(toRef(target)) : null
    const refused = this.passSafetyGate(action, actedElement, iteration, {
      fromVision,
      target,
      targetLabel,
    })
    if (refused) return refused

    const task = this.checkpoint(iteration, action)
    this.params.onCheckpoint?.(task)
    return this.act(iteration, action, task, decision, {
      actedElement,
      targetLabel,
      target,
      fingerprint,
      decideMs,
      valueMs,
    })
  }

  private async checkDecision(
    decision: DecideResult,
    fromVision: boolean,
  ): Promise<IterationResult | null> {
    const blocked = blockedEnding(decision)
    if (blocked) return this.end(blocked.ending, blocked.detail)
    if (
      !fromVision &&
      decision.action !== 'done' &&
      (decision.candidateCount ?? THIN_PAGE_CANDIDATES) < THIN_PAGE_CANDIDATES &&
      (await this.visionStep('almost nothing on the page to choose from'))
    ) {
      return NEXT
    }
    const done = doneEnding(decision, this.history, this.steps)
    if (done) return this.end(done.ending)
    if (decision.stuckProbability >= STUCK_PROBABILITY_THRESHOLD) {
      return this.escalate('stuck score high', 'stuck after recovery', 'stuck')
    }
    const targetStop = targetEnding(decision)
    if (targetStop) return this.end(targetStop.ending, targetStop.detail)

    if (decision.action === 'fill' && decision.target && !isTextField(decision.target)) {
      if (!this.retriedForField) {
        this.retriedForField = true
        this.trace(
          'field retry',
          `Jev chose to type into ${decision.target}, which is not a text field. Waiting for the page to settle and deciding again.`,
        )
        await waitForSettle(window.location.href)
        return NEXT
      }
      if (await this.visionStep('no text field to type into')) return NEXT
      return this.end('no-field')
    }
    return null
  }

  private async handleRepeat(
    action: ExecutableAction,
    decision: DecideResult,
  ): Promise<IterationResult> {
    const succeeded = await repeatedOutcome(
      action,
      this.lastInteraction!,
      this.params.readRelatedStatus,
    )
    if (succeeded && goalScoreOf(decision) >= REPEAT_DONE_GOAL && lastStepConfirmed(this.steps)) {
      return this.end('repeated-done')
    }
    return this.escalate(
      'repeated a step that did not work',
      'repeating after recovery',
      'repeated-stuck',
    )
  }

  private passSafetyGate(
    action: ExecutableAction,
    actedElement: HTMLElement | null,
    iteration: number,
    about: { fromVision: boolean; target?: string; targetLabel?: string },
  ): JevLoopOutcome | null {
    const verdict = checkAction(action, actedElement)
    const { mode } = this.params
    const finalAllowed =
      verdict.kind === 'final' && verdict.verb === this.allowedFinalAction && mode !== 'demo'
    jevLive.acting({
      index: iteration,
      action: action.type,
      targetLabel: about.targetLabel,
      value:
        action.type === 'fill' ? action.value : action.type === 'search' ? action.query : undefined,
      fromVision: about.fromVision,
      gate:
        verdict.kind === 'final'
          ? `${verdict.verb}${finalAllowed ? ' allowed' : ' stopped'}`
          : verdict.kind,
    })
    this.trace(
      'action',
      actionText(
        action,
        about.fromVision,
        about.target,
        about.targetLabel,
        !!actedElement,
        verdict,
        finalAllowed,
      ),
    )
    if (verdict.kind === 'blocked') {
      return this.end('refused', { label: verdict.label, reason: verdict.reason })
    }
    if (verdict.kind === 'final' && mode === 'demo') {
      return this.end('demo-stopped', { label: verdict.label, verb: verdict.verb })
    }
    if (verdict.kind === 'final' && this.allowedFinalAction !== verdict.verb) {
      return this.end('needs-consent', { label: verdict.label, verb: verdict.verb })
    }
    return null
  }

  private async act(
    iteration: number,
    action: ExecutableAction,
    task: DoingTask,
    decision: DecideResult,
    about: {
      actedElement: HTMLElement | null
      targetLabel?: string
      target?: string
      fingerprint?: string
      decideMs: number
      valueMs: number
    },
  ): Promise<IterationResult> {
    const before = uncappedSnapshot()
    const lateChanges = this.previousSnapshot
      ? diffContextSnapshots(this.previousSnapshot, before.snapshot)
      : []
    const wiresBefore = readTripwires(about.actedElement)

    const actStartedAt = performance.now()
    let result: StepResult
    try {
      result = await this.params.executeStep(action, task)
    } catch {
      return this.end(this.signal.aborted ? 'aborted' : 'error')
    }
    const actMs = Math.round(performance.now() - actStartedAt)
    if (this.signal.aborted) return this.end('aborted')

    const observed = await observeStep(
      before.snapshot,
      wiresBefore,
      about.actedElement,
      result,
      this.signal,
    )
    if (!observed) return this.end('aborted')
    const { changes, tripwires, path } = observed

    const changeLines = [
      ...formatChangesForModel(changes),
      ...formatChangesForModel(lateChanges).map((line) => LATE_CHANGE_PREFIX + line),
    ]
    const { verification, events } = result
    this.steps.push({
      index: iteration,
      action,
      targetLabel: about.targetLabel,
      verification,
      events,
      changes: changeLines,
      tripwires,
      path,
    })
    jevLive.result(changeLines, tripwires, path, actMs)
    this.trace(
      'result',
      resultText(
        verification,
        events,
        path,
        {
          decideMs: about.decideMs,
          valueMs: about.valueMs,
          actMs,
          settleMs: observed.settleMs,
          snapshotMs: before.ms + observed.snapshotMs,
        },
        changeLines,
        tripwires,
      ),
    )
    this.params.onStep({ action, verification, events })

    this.lastInteraction = {
      userRequest: this.params.userRequest,
      action,
      verification,
      events,
      contextChanges: changeLines,
      tripwires,
      expected: decision.expected,
    }
    if (decision.stage === 'controls' && lastStepConfirmed(this.steps)) return this.end('done')
    this.history.push({ action, fingerprint: about.fingerprint })
    if (about.target) trackTickedItem(this.tickedItems, toRef(about.target), tripwires)
    this.previousSnapshot = observed.after
    this.focusRefs = findFocusRefs(changes, expandedByAction(tripwires))
    return NEXT
  }
}

export async function runJevContinuationLoop(params: JevLoopParams): Promise<JevLoopOutcome> {
  const run = new JevRun(params)
  run.start()
  for (let iteration = params.startIteration ?? 0; iteration < MAX_ITERATIONS; iteration++) {
    const result = await run.iteration(iteration)
    if (result !== NEXT) return result
  }
  return run.end(params.signal.aborted ? 'aborted' : 'capped')
}
