import type { ExecutableAction } from '@/ai/buiAction'
import { getBrowserContext } from '@/browser/context'
import {
  buildContextSnapshot,
  describeRefTarget,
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
import { traceJev } from '@/services/trace/traceClient'
import type { LastInteraction } from '@/session/lastInteraction'
import { buildCheckpoint } from '@/session/doingTask'
import type { DoingTask, NavigatorNotes } from '@/session/doingTask'
import { waitForSettle } from '@/verification/waitForSettle'

import { beginPace } from '@/lib/pace'

import { backOutDecision, isLayerOpen, openLayerOnPage, wantsBackOut } from './backOut'
import type { BackOut } from './backOut'
import { pageScrollDecision, wantsPageScroll } from './pageScroll'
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
  goalScoreOf,
  isRepeat,
  isTextField,
  lastStepConfirmed,
  NO_TARGET,
  repeatedOutcome,
  REPEAT_DONE_GOAL,
  STUCK_PROBABILITY_THRESHOLD,
  targetEnding,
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
const LATE_CHANGE_PREFIX = 'after the previous step settled, '

function linesForModel(changes: ContextChange[], lateChanges: ContextChange[]): string[] {
  return [
    ...formatChangesForModel(changes),
    ...formatChangesForModel(lateChanges).map((line) => LATE_CHANGE_PREFIX + line),
  ]
}
const LIVE_NOTE_EVENTS = new Set(['field retry'])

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
  private pageMapMs = 0
  private readonly offeredFields = new Set<HTMLElement>()
  private readonly allowedFinals: Set<FinalVerb>
  private plan: string[] = []
  private memory = ''
  private readonly earlierPath: string[]
  private recipeUsed: string | undefined
  private needsLook: string | undefined

  constructor(private readonly params: JevLoopParams) {
    this.lastInteraction = params.lastInteraction
    if (params.lastInteraction) this.history.push({ action: params.lastInteraction.action })
    this.allowedFinals = allowedFinalVerbs(params.finalAction, params.userWords)
    this.plan = params.notes?.plan ?? []
    this.memory = params.notes?.memory ?? ''
    this.earlierPath = params.notes?.path ?? []
  }

  private notes(): NavigatorNotes {
    const path = [...this.earlierPath, ...progressOf(this.steps)].slice(-MAX_PROGRESS_STEPS)
    return { memory: this.memory || undefined, plan: this.plan, path }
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
      notes: this.notes(),
      recipeUsed: this.recipeUsed,
    }
  }

  private keepNavigatorNotes(decision: DecideResult) {
    if (decision.source !== 'navigator') return
    this.plan = decision.plan ?? []
    this.memory = decision.memory ?? ''
    if (decision.recipeUsed) this.recipeUsed = decision.recipeUsed
  }

  private async recover(reason: string): Promise<boolean> {
    if (this.recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) return false
    this.recoveryAttempts += 1
    this.needsLook = reason
    this.scopes.clear()
    this.trace(
      `recovery ${this.recoveryAttempts}`,
      `${reason}. Waiting for the page to settle, then deciding again.`,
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

  private async escalate(reason: string, ending: JevLoopEnding): Promise<IterationResult> {
    return (await this.recover(reason)) ? NEXT : this.end(ending)
  }

  private decide(): Promise<BackendResult<DecideResult>> {
    const mapStartedAt = performance.now()
    const context = getBrowserContext()
    const focusRefs = this.scopes.refs(() => uncappedSnapshot().snapshot)
    this.pageMapMs = Math.round(performance.now() - mapStartedAt)
    const needsLook = this.needsLook
    this.needsLook = undefined
    return requestNextAction({
      context,
      userRequest: this.params.userRequest,
      lastInteraction: this.lastInteraction,
      focusRefs,
      userWords: this.params.userWords,
      selectedRefs: Array.from(this.tickedItems),
      taskId: this.params.taskId,
      ...this.notesForDecide(),
      recipes: this.params.recipes,
      laterSteps: this.params.laterSteps,
      needsLook,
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
      notes: this.notes(),
    })
  }

  private notesForDecide() {
    const { memory, plan, path } = this.notes()
    return { history: path, plan, memory }
  }

  async iteration(iteration: number): Promise<IterationResult> {
    if (this.signal.aborted) return this.end('aborted')

    const decideStartedAt = performance.now()
    const decided = await this.decide()
    if (this.signal.aborted) return this.end('aborted')
    if (!decided.ok) return this.end('request-failed', { error: decided.error })
    const decision = decided.data
    this.keepNavigatorNotes(decision)
    const decideMs = Math.round(performance.now() - decideStartedAt)
    this.finalDecision = decision
    jevLive.decided(decision)

    const stop = await this.checkDecision(decision, iteration)
    if (stop) return stop

    const backOut = this.backOut(this.scrollPage(decision))
    const valueStartedAt = performance.now()
    const built = await buildJevAction(backOut.decision, this.valueSource())
    const valueMs = Math.round(performance.now() - valueStartedAt)
    if (this.signal.aborted) return this.end('aborted')
    if (!built.ok) return this.end('request-failed', { error: built.error })
    const action = built.data
    if (!action) {
      return this.escalate('no action could be built', 'no-action')
    }

    const target = actionTarget(action)
    const fingerprint = target ? fingerprintOfRef(toRef(target)) : undefined
    const repeat = this.checkRepeat(action, fingerprint, decision)
    if (repeat) return repeat

    const targetLabel = target ? labelFor(target) : undefined
    const actedElement = target ? resolveByRef(toRef(target)) : null
    const refused = this.passSafetyGate(action, actedElement, iteration, {
      target,
      targetLabel,
      expected: decision.expected,
    })
    if (refused) return refused

    const task = this.checkpoint(iteration, action)
    this.params.onCheckpoint?.(task)
    const result = await this.act(iteration, action, task, decision, {
      actedElement,
      targetLabel,
      target,
      fingerprint,
      decideMs,
      valueMs,
    })
    if (result === NEXT) await this.finishBackOut(backOut.layer, iteration)
    return result
  }

  private scrollPage(decision: DecideResult): DecideResult {
    if (!wantsPageScroll(decision)) return decision
    const out = pageScrollDecision(decision)
    this.trace(
      'page scroll',
      out.target
        ? `Scrolling down to ${labelFor(out.target)}.`
        : 'Nothing further down to scroll to.',
    )
    return out
  }

  private backOut(decision: DecideResult): BackOut {
    if (!wantsBackOut(decision)) return { decision, layer: null }
    const out = backOutDecision(decision, this.scopes.top()?.layer ?? openLayerOnPage())
    const how = out.decision.action === 'press' ? `pressing ${out.decision.key}` : 'going back'
    this.trace(
      'back out',
      out.layer ? `Closing the open menu or dialog by ${how}.` : `Nothing is open, ${how}.`,
    )
    return out
  }

  private async finishBackOut(layer: HTMLElement | null, iteration: number) {
    if (!layer || !isLayerOpen(layer)) return
    this.trace('back out', 'The menu or dialog is still open, so trying what opened it.')
    await this.closePopup(this.scopes.release(), iteration)
  }

  private async checkDecision(
    decision: DecideResult,
    iteration: number,
  ): Promise<IterationResult | null> {
    return (
      this.checkPage(decision) ??
      (await this.checkEnding(decision)) ??
      (await this.checkPopup(decision, iteration)) ??
      this.checkTarget(decision) ??
      (await this.checkFieldTarget(decision))
    )
  }

  private checkPage(decision: DecideResult): IterationResult | null {
    const blocked = blockedEnding(decision)
    if (blocked && !this.fixesFormError(blocked.detail?.blocker, decision)) {
      return this.end(blocked.ending, blocked.detail)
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
      return this.escalate('stuck score high', 'stuck')
    }
    return null
  }

  private async checkPopup(
    decision: DecideResult,
    iteration: number,
  ): Promise<IterationResult | null> {
    const handledElsewhere = wantsBackOut(decision) || wantsPageScroll(decision)
    if (!decision.focused || handledElsewhere || !this.popupFinished(decision)) return null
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
    return this.escalate('repeated a step that did not work', 'repeated-stuck')
  }

  private passSafetyGate(
    action: ExecutableAction,
    actedElement: HTMLElement | null,
    iteration: number,
    about: { target?: string; targetLabel?: string; expected?: string },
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
      gate:
        verdict.kind === 'final'
          ? `${verdict.verb}${finalAllowed ? ' allowed' : ' stopped'}`
          : verdict.kind,
    })
    this.trace(
      'action',
      actionText(action, about.target, about.targetLabel, !!actedElement, verdict, finalAllowed),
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
    if (result.verification.targetFound !== false) {
      this.afterStep(historyEntry, about.actedElement, result.verification.urlChanged)
    }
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
    jevLive.stopped(params.taskId)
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
