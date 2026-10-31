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
import { diffContextSnapshots, formatChangesForModel } from '@/browser/context/diffContext'
import type { ContextChange } from '@/browser/context/diffContext'
import type { FinalVerb } from '@/ai/turnAction'
import type { BackendResult } from '@/lib/backendError'
import { isFullyOnScreen } from '@/lib/geometry'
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

import { beginPace } from '@/lib/pace'

import { buildJevAction } from './buildJevAction'
import type { ValueSource } from './buildJevAction'
import {
  continuesForm,
  FORM_CONTINUES,
  FORM_NOT_SAVED,
  changesForm,
  FORM_NOT_SAVED_AT_END,
  leavesForm,
  STEP_NOT_STARTED,
  LIST_STILL_OPEN,
  listLeftOpen,
} from './formFlow'
import { formAround } from './formValues'
import { applyFills, describeBatchResult, planRestOfForm, planWholeForm } from './formBatch'
import type { PlannedFill } from './formBatch'
import { describeLostField, FieldLedger, readFieldValues } from './fieldLedger'
import { FocusScopes } from './focusScopes'
import { describeJevStep } from './jevSummary'
import { jevLive } from './jevLive'
import {
  blockedEnding,
  doneEnding,
  settleUnsureDone,
  goalScoreOf,
  isRepeat,
  isTextField,
  lastStepConfirmed,
  NO_TARGET,
  repeatedOutcome,
  REPEAT_DONE_GOAL,
  STUCK_PROBABILITY_THRESHOLD,
  targetEnding,
  THIN_PAGE_CANDIDATES,
  trackTickedItem,
} from './jevRules'
import { actionText, endText, resultText, startText } from './jevTraceText'
import type { StepTimings } from './jevTraceText'
import type {
  HistoryEntry,
  JevEndingDetail,
  JevLoopEnding,
  JevLoopOutcome,
  JevLoopParams,
  JevStepRecord,
} from './jevTypes'
import { allowedFinalVerbs, checkAction, keepsAsDraft } from './safetyGate'
import type { GateVerdict } from './safetyGate'
import { actionTarget, MAX_DECISIONS, MAX_ITERATIONS } from './stepTypes'
import type { StepResult } from './stepTypes'

const MAX_LABEL_CHARS = 60
const MAX_RECOVERY_ATTEMPTS = 2
const MAX_NUDGES = 3
const MAX_PROGRESS_STEPS = 12
const MAX_PROGRESS_CHARS = 480
const MAX_FORM_ERROR_FIXES = 4
const STATUS_PREFIX = 'status or alert message: '
const MAX_STEPS_WITHOUT_CHANGE = 3
const MAX_VISION_USES = 2
const RECOVERY_SCROLL_SHARE = 0.8
const ACTIONABLE_SELECTOR =
  'a[href], button, input, textarea, select, [contenteditable="true"], [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="row"], [role="textbox"]'
const LATE_CHANGE_PREFIX = 'after the previous step settled, '

function linesForModel(changes: ContextChange[], lateChanges: ContextChange[]): string[] {
  return [
    ...formatChangesForModel(changes),
    ...formatChangesForModel(lateChanges).map((line) => LATE_CHANGE_PREFIX + line),
  ]
}
const LIVE_NOTE_EVENTS = new Set(['vision', 'field retry'])

function labelFor(target: string): string {
  return truncate(describeRefTarget(toRef(target)), MAX_LABEL_CHARS)
}

function alreadyDoneNote(action: ExecutableAction): string {
  const target = actionTarget(action)
  const what = target ? `"${labelFor(target)}"` : 'That step'
  return `${what} is already done, there is nothing to repeat. Carry on with what is left of the task, or finish if nothing is.`
}

function progressOf(steps: JevStepRecord[]): string[] {
  return steps.slice(-MAX_PROGRESS_STEPS).map((step) => {
    const status = [...step.tripwires, ...step.changes].find((line) =>
      line.startsWith(STATUS_PREFIX),
    )
    const said = status
      ? `, and the page said "${truncate(status.slice(STATUS_PREFIX.length), MAX_LABEL_CHARS)}"`
      : ''
    return truncate(describeJevStep(step) + said, MAX_PROGRESS_CHARS)
  })
}

function lastRepeatIndex(
  history: HistoryEntry[],
  action: ExecutableAction,
  fingerprint: string | undefined,
): number {
  for (let index = history.length - 1; index >= 0; index--) {
    const entry = history[index]
    if (entry && isRepeat(action, fingerprint, entry)) return index
  }
  return -1
}

function closedByLastStep(steps: JevStepRecord[]): boolean {
  return !!steps.at(-1)?.tripwires.some((line) => line.includes('expanded: true → false'))
}

const SITE_SEARCH_NOTE =
  "Bui is working in a hidden tab on this site: use this site's own search box, links and pages, never a web search."

function secretNote(label: string): string {
  return `Bui never types into "${label}" (a password or other secret): leave it for the user and carry on with the rest of the task.`
}

function isScrollToVisible(action: ExecutableAction): boolean {
  if (action.type !== 'scroll') return false
  const element = resolveByRef(toRef(action.target))
  return !!element && isFullyOnScreen(element.getBoundingClientRect())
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
  private readonly scopes = new FocusScopes()
  private readonly ledger = new FieldLedger()
  private readonly history: HistoryEntry[] = []
  private readonly steps: JevStepRecord[] = []
  private readonly tickedItems = new Set<string>()
  private retriedForField = false
  private stepsWithoutChange = 0
  private recoveryAttempts = 0
  private nudges = 0
  private formContinues = false
  private formErrorFixes = 0
  private unsavedForm: Element | null = null
  private startNoted = false
  private readonly warnedForms = new Set<Element>()
  private readonly retried = new Set<string>()
  private visionUses = 0
  private pendingVision: DecideResult | null = null
  private pageMapMs = 0
  private readonly offeredFields = new Set<HTMLElement>()
  private readonly allowedFinals: Set<FinalVerb>

  constructor(private readonly params: JevLoopParams) {
    this.lastInteraction = params.lastInteraction
    if (params.lastInteraction) this.history.push({ action: params.lastInteraction.action })
    this.allowedFinals = allowedFinalVerbs(params.finalAction, params.userWords)
  }

  private get signal() {
    return this.params.signal
  }

  get actedSteps(): number {
    return this.steps.length
  }

  start() {
    jevLive.start(this.params.taskId, this.params.userRequest, this.params.userWords ?? '')
    this.trace('start', startText(this.params, this.allowedFinals))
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
      stepsBeforeResume: this.params.startIteration ?? 0,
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
    this.scopes.clear()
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

  private fixesFormError(blocker: string | undefined, decision: DecideResult): boolean {
    if (blocker !== 'validation_error' || this.formErrorFixes >= MAX_FORM_ERROR_FIXES) return false
    const target = decision.target
    if (decision.action === 'done' || !target || target === NO_TARGET) return false
    const failed = this.steps.at(-1)?.action
    if (failed && 'target' in failed && toRef(failed.target) === toRef(target)) return false
    this.formErrorFixes += 1
    this.trace('form error', `Letting Jev fix the form error by acting on ${labelFor(target)}.`)
    return true
  }

  private valueSource(): ValueSource {
    return { ...this.params, progress: progressOf(this.steps) }
  }

  private refuse(verdict: Extract<GateVerdict, { kind: 'blocked' }>): IterationResult {
    if (verdict.reason === 'secret-field' && this.nudge(secretNote(verdict.label))) return NEXT
    return this.end('refused', { label: verdict.label, reason: verdict.reason })
  }

  private nudge(note: string): boolean {
    if (this.nudges >= MAX_NUDGES || !this.addNote(note)) return false
    this.nudges += 1
    return true
  }

  private addNote(note: string): boolean {
    if (!this.lastInteraction) return false
    this.trace('nudge', note)
    const changes = this.lastInteraction.contextChanges ?? []
    this.lastInteraction = { ...this.lastInteraction, contextChanges: [...changes, note] }
    return true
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
    const mapStartedAt = performance.now()
    const context = getBrowserContext()
    const focusRefs = this.scopes.refs(() => uncappedSnapshot().snapshot)
    this.pageMapMs = Math.round(performance.now() - mapStartedAt)
    return requestNextAction({
      context,
      userRequest: this.params.userRequest,
      lastInteraction: this.lastInteraction,
      focusRefs,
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
      answerAfter: params.answerAfter,
      pendingAction: action,
      resumeAnyHost: action.type === 'search' || action.type === 'back',
      rescued: params.rescued,
      laterSteps: params.laterSteps,
    })
  }

  private settleDone(decided: DecideResult): DecideResult {
    const decision = settleUnsureDone(decided)
    if (decision.action !== decided.action) {
      this.trace(
        'unsure done',
        `Jev only just chose done while the goal looked unfinished, so it takes ${decision.action} instead.`,
      )
    }
    return decision
  }

  async iteration(iteration: number): Promise<IterationResult> {
    if (this.signal.aborted) return this.end('aborted')

    const decideStartedAt = performance.now()
    const fromVision = this.pendingVision !== null
    const decided = await this.decide()
    if (this.signal.aborted) return this.end('aborted')
    if (!decided.ok) return this.end('request-failed', { error: decided.error })
    const decision = this.settleDone(decided.data)
    const decideMs = Math.round(performance.now() - decideStartedAt)
    this.finalDecision = decision
    jevLive.decided(decision)

    const stop = await this.checkDecision(decision, fromVision, iteration)
    if (stop) return stop

    const valueStartedAt = performance.now()
    const built = await buildJevAction(decision, this.valueSource())
    const valueMs = Math.round(performance.now() - valueStartedAt)
    if (this.signal.aborted) return this.end('aborted')
    if (!built.ok) return this.end('request-failed', { error: built.error })
    const action = built.data
    if (!action) {
      return this.escalate('no action could be built', 'no action after recovery', 'no-action')
    }

    const target = actionTarget(action)
    const fingerprint = target ? fingerprintOfRef(toRef(target)) : undefined
    const repeat = this.checkRepeat(action, fingerprint, decision)
    if (repeat) return repeat

    const targetLabel = target ? labelFor(target) : undefined
    const actedElement = target ? resolveByRef(toRef(target)) : null
    const refused = this.passSafetyGate(action, actedElement, iteration, {
      fromVision,
      target,
      targetLabel,
      expected: decision.expected,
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
    iteration: number,
  ): Promise<IterationResult | null> {
    return (
      (await this.checkPage(decision, fromVision)) ??
      (await this.checkEnding(decision)) ??
      (await this.checkPopup(decision, iteration)) ??
      this.checkTarget(decision) ??
      (await this.checkFieldTarget(decision))
    )
  }

  private async checkPage(
    decision: DecideResult,
    fromVision: boolean,
  ): Promise<IterationResult | null> {
    const blocked = blockedEnding(decision)
    if (blocked && !this.fixesFormError(blocked.detail?.blocker, decision)) {
      return this.end(blocked.ending, blocked.detail)
    }
    const thinPage =
      !fromVision &&
      !decision.focused &&
      decision.action !== 'done' &&
      (decision.candidateCount ?? THIN_PAGE_CANDIDATES) < THIN_PAGE_CANDIDATES
    if (thinPage && (await this.visionStep('almost nothing on the page to choose from'))) {
      return NEXT
    }
    return null
  }

  private async checkEnding(decision: DecideResult): Promise<IterationResult | null> {
    const done = doneEnding(decision, this.history, this.steps)
    if (done && (this.unsavedAtEnd() || this.notStartedYet())) return NEXT
    if (done && this.formContinues) {
      this.formContinues = false
      if (this.addNote(FORM_CONTINUES)) return NEXT
    }
    if (done) {
      const lost = this.ledger.firstLost()
      return lost ? this.end('value-lost', { label: lost }) : this.end(done.ending)
    }
    if (decision.stuckProbability >= STUCK_PROBABILITY_THRESHOLD) {
      return this.escalate('stuck score high', 'stuck after recovery', 'stuck')
    }
    return null
  }

  private async checkPopup(
    decision: DecideResult,
    iteration: number,
  ): Promise<IterationResult | null> {
    if (!decision.focused || !this.popupFinished(decision)) return null
    this.trace(
      'leave popup',
      `Jev chose ${decision.target ?? 'nothing'} inside the open popup, which means the popup is finished. Deciding again over the whole page.`,
    )
    await this.closePopup(this.scopes.release(), iteration)
    return this.signal.aborted ? this.end('aborted') : NEXT
  }

  private checkTarget(decision: DecideResult): IterationResult | null {
    const targetStop = targetEnding(decision)
    return targetStop ? this.end(targetStop.ending, targetStop.detail) : null
  }

  private async checkFieldTarget(decision: DecideResult): Promise<IterationResult | null> {
    if (decision.action !== 'fill' || !decision.target || isTextField(decision.target)) return null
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

  private async closePopup(opener: HTMLElement | null, iteration: number) {
    if (!opener) return
    const action: ExecutableAction = { type: 'click', target: refForElement(opener) }
    this.trace(
      'close popup',
      `The popup is still open, so clicking what opened it: ${labelFor(action.target)}.`,
    )
    try {
      await this.params.executeStep(action, this.checkpoint(iteration, action))
    } catch {
      return
    }
  }

  private popupFinished(decision: DecideResult): boolean {
    const target = decision.target
    if (!target || target === NO_TARGET) return true
    if (this.tickedItems.has(toRef(target))) return true
    return decision.action === 'fill' && !isTextField(target)
  }

  private afterStep(entry: HistoryEntry, acted: HTMLElement | null, navigated: boolean) {
    if (navigated) {
      this.history.length = 0
      this.unsavedForm = null
      return
    }
    this.history.push(entry)
    if (acted && changesForm(entry.action, acted)) {
      this.unsavedForm = formAround(acted) ?? this.unsavedForm
    }
  }

  private checkRepeat(
    action: ExecutableAction,
    fingerprint: string | undefined,
    decision: DecideResult,
  ): Promise<IterationResult> | null {
    const prior = lastRepeatIndex(this.history, action, fingerprint)
    if (!this.lastInteraction || prior < 0 || this.allowsRetry(prior, fingerprint)) return null
    return this.handleRepeat(action, decision)
  }

  private leavesUnsavedForm(action: ExecutableAction, acted: HTMLElement | null): boolean {
    const form = this.unsavedForm
    if (!form?.isConnected || this.warnedForms.has(form) || !leavesForm(action, acted, form)) {
      return false
    }
    this.warnedForms.add(form)
    return this.addNote(FORM_NOT_SAVED)
  }

  private notStartedYet(): boolean {
    const chained = !!this.params.lastInteraction && !this.params.startIteration
    if (!chained || this.params.rescued || this.steps.length > 0 || this.startNoted) return false
    this.startNoted = true
    return this.addNote(STEP_NOT_STARTED)
  }

  private unsavedAtEnd(): boolean {
    const form = this.unsavedForm
    if (!form?.isConnected || this.warnedForms.has(form)) return false
    if (keepsAsDraft(this.params.userWords)) return false
    this.warnedForms.add(form)
    return this.addNote(FORM_NOT_SAVED_AT_END)
  }

  private allowsRetry(prior: number, fingerprint: string | undefined): boolean {
    const key = fingerprint ?? String(prior)
    const straightAfter = prior === this.history.length - 1
    if (this.retried.has(key) || (straightAfter && !closedByLastStep(this.steps))) return false
    this.retried.add(key)
    this.trace(
      'retry',
      'Trying a step again after other steps changed the page since the first try.',
    )
    return true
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
    if (isScrollToVisible(action) && this.nudge(alreadyDoneNote(action))) return NEXT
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
    about: { fromVision: boolean; target?: string; targetLabel?: string; expected?: string },
  ): IterationResult | null {
    const { mode } = this.params
    if (mode === 'quiet' && action.type === 'search') {
      return this.nudge(SITE_SEARCH_NOTE) ? NEXT : this.end('stuck')
    }
    const verdict = checkAction(action, actedElement, about.expected)
    const finalAllowed =
      verdict.kind === 'final' &&
      this.allowedFinals.has(verdict.verb) &&
      mode !== 'demo' &&
      mode !== 'quiet'
    this.formContinues = continuesForm(verdict, finalAllowed)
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
    if (verdict.kind === 'blocked') return this.refuse(verdict)
    if (verdict.kind === 'final' && mode === 'demo') {
      return this.end('demo-stopped', { label: verdict.label, verb: verdict.verb })
    }
    if (verdict.kind === 'final' && !finalAllowed) {
      const leaves = mode === 'quiet' || keepsAsDraft(this.params.userWords)
      const ending = leaves ? 'left-for-user' : 'needs-consent'
      return this.end(ending, { label: verdict.label, verb: verdict.verb })
    }
    return this.leavesUnsavedForm(action, actedElement) ? NEXT : null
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
    const batchLines = await this.fillRestOfForm(action, about.actedElement)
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
    const { changes, path } = observed
    const historyEntry: HistoryEntry = { action, fingerprint: about.fingerprint }
    const tripwires = [
      ...observed.tripwires,
      ...this.checkFieldsKept(before.snapshot, observed.after, action, about, historyEntry),
    ]

    const changeLines = [...batchLines, ...linesForModel(changes, lateChanges)]
    const { verification, events } = result
    this.recordStep(
      {
        index: iteration,
        action,
        targetLabel: about.targetLabel,
        verification,
        events,
        changes: changeLines,
        tripwires,
        path,
      },
      decision,
      {
        decideMs: about.decideMs,
        pageMapMs: this.pageMapMs,
        valueMs: about.valueMs,
        actMs,
        settleMs: observed.settleMs,
        snapshotMs: before.ms + observed.snapshotMs,
      },
    )
    if (decision.stage === 'controls' && lastStepConfirmed(this.steps)) return this.end('done')
    if (this.noteProgress(changeLines, tripwires)) return this.end('stuck')
    this.afterStep(historyEntry, about.actedElement, result.verification.urlChanged)
    if (about.target) trackTickedItem(this.tickedItems, toRef(about.target), tripwires)
    this.previousSnapshot = observed.after
    this.scopes.update(changes, observed.after, expandedByAction(tripwires), about.actedElement)
    return NEXT
  }

  private async fillRestOfForm(
    action: ExecutableAction,
    acted: HTMLElement | null,
  ): Promise<string[]> {
    const listNote = action.type === 'click' && listLeftOpen(acted) ? [LIST_STILL_OPEN] : []
    if (this.params.mode !== 'quick' || action.type !== 'fill' || !acted) return listNote
    return this.applyPlanned(await planRestOfForm(acted, this.valueSource(), this.offeredFields))
  }

  async fillWholeForm(): Promise<void> {
    const fills = await planWholeForm(this.valueSource(), this.offeredFields)
    if (fills.length === 0 || this.signal.aborted) return
    await this.applyPlanned(fills)
    await waitForSettle(window.location.href)
  }

  private async applyPlanned(fills: PlannedFill[]): Promise<string[]> {
    if (fills.length === 0 || this.signal.aborted) return []
    await applyFills(fills)
    const lines = describeBatchResult(fills)
    this.trace('form', lines.join(' | '))
    return lines
  }

  private recordStep(step: JevStepRecord, decision: DecideResult, timings: StepTimings) {
    const { action, verification, events, changes, tripwires, path } = step
    this.steps.push(step)
    jevLive.result(changes, tripwires, path, timings.actMs)
    this.trace('result', resultText(verification, events, path, timings, changes, tripwires))
    this.params.onStep({ action, verification, events, targetLabel: step.targetLabel })
    this.lastInteraction = {
      userRequest: this.params.userRequest,
      action,
      verification,
      events,
      contextChanges: changes,
      tripwires,
      expected: decision.expected,
    }
  }

  private noteProgress(changeLines: string[], tripwires: string[]): boolean {
    const changed = changeLines.length > 0 || tripwires.length > 0
    this.stepsWithoutChange = changed ? 0 : this.stepsWithoutChange + 1
    return this.stepsWithoutChange >= MAX_STEPS_WITHOUT_CHANGE
  }

  private checkFieldsKept(
    before: ContextSnapshot,
    after: ContextSnapshot,
    action: ExecutableAction,
    about: { actedElement: HTMLElement | null; target?: string },
    cause: HistoryEntry,
  ): string[] {
    const submitted =
      action.type === 'search' || checkAction(action, about.actedElement).kind === 'final'
    const lost = this.ledger.record(
      readFieldValues(before.tree),
      readFieldValues(after.tree),
      about.target ? toRef(about.target) : undefined,
      cause,
      submitted,
    )
    return lost.map((field) => {
      const undone = new Set(this.ledger.undoneSteps(field))
      const kept = this.history.filter((entry) => !undone.has(entry))
      this.history.splice(0, this.history.length, ...kept)
      const line = describeLostField(field)
      this.trace('value lost', `${line}. ${undone.size} earlier step(s) may be done again.`)
      return line
    })
  }
}

export async function runJevContinuationLoop(params: JevLoopParams): Promise<JevLoopOutcome> {
  const endPace = beginPace(params.mode === 'quick' || params.mode === 'quiet')
  try {
    return await runIterations(params)
  } finally {
    endPace()
  }
}

async function runIterations(params: JevLoopParams): Promise<JevLoopOutcome> {
  const run = new JevRun(params)
  run.start()
  const first = params.startIteration ?? 0
  if (params.mode === 'quick' && first === 0) await run.fillWholeForm()
  for (
    let iteration = first;
    iteration < first + MAX_DECISIONS && first + run.actedSteps < MAX_ITERATIONS;
    iteration++
  ) {
    const result = await run.iteration(iteration)
    if (result !== NEXT) return result
  }
  return run.end(params.signal.aborted ? 'aborted' : 'capped')
}
