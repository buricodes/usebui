import { observeOutcome } from '@/observation'
import type { ObservationEvent } from '@/observation'
import { diffTripwires, readTripwires } from '@/observation/tripwires'
import { getBrowserContext } from '@/browser/context'
import {
  buildContextSnapshot,
  describeFieldForValue,
  describeRefTarget,
  fingerprintOfRef,
  refForElement,
  resolveByRef,
} from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import {
  diffContextSnapshots,
  findFocusRefs,
  formatChangesForModel,
} from '@/browser/context/diffContext'
import type { ContextChange } from '@/browser/context/diffContext'
import { generateFieldContent, requestNextAction } from '@/services/decide'
import type { DecideResult } from '@/services/decide'
import type { BackendError, BackendResult } from '@/lib/backendError'
import type { BuiAction } from '@/ai/buiAction'
import type { LastInteraction } from '@/session/lastInteraction'
import type { TaskState } from '@/session/taskState'
import type { ContextVerification } from '@/types/browserContext'
import { waitForSettle } from '@/verification/waitForSettle'
import { DOCK_HOST_ID } from '@/const/dom'
import { requestLocate } from '@/services/locate/locateClient'
import type { LocateResult } from '@/services/locate/protocol'
import { FILLABLE_SELECTOR } from '@/browser/actions/elementFinder'

import { checkAction, confirmFinalAction } from './safetyGate'
import { describeJevStep } from './jevOutcome'
import { traceJev } from '@/services/trace/traceClient'
import { jevLive } from './jevLive'
import type { FinalVerb } from './safetyGate'

import { actionTarget, isSameAction, MAX_ITERATIONS } from './executionLoop'
import type { ExecutionStep, StepExecutor } from './executionLoop'

const GOAL_PROBABILITY_THRESHOLD = 0.85
const STUCK_PROBABILITY_THRESHOLD = 0.85
const MIN_ACTIONABLE_CONFIDENCE = 0.5
const CONFIDENT_TARGET_PROBABILITY = 0.9
const CONFIDENT_TARGET_MARGIN = 0.5
const MAX_LABEL_CHARS = 60
const BLOCKER_CONFIDENCE = 0.6
const STOPPING_BLOCKERS = new Set(['login', 'captcha', 'permission', 'validation_error'])
const AMBIGUOUS_TOP_PROBABILITY = 0.35
const AMBIGUOUS_MARGIN = 0.08
const MULTIPLE_ITEMS_CONFIDENCE = 0.6
const REPEAT_DONE_GOAL = 0.6
const FAILED_STEP_CONFIDENCE = 0.3
const NO_TARGET = 'none'
const MAX_RECOVERY_ATTEMPTS = 2
const MAX_VISION_USES = 2
const THIN_PAGE_CANDIDATES = 4
const ACTIONABLE_SELECTOR =
  'a[href], button, input, textarea, select, [contenteditable="true"], [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="row"], [role="textbox"]'
const LATE_CHANGE_PREFIX = 'after the previous step settled, '

const BADGE_STYLE =
  'background:#7c3aed;color:#fff;padding:1px 6px;border-radius:3px;font-weight:bold'
const DIM_STYLE = 'color:#9333ea;font-weight:normal'

type ExecutableAction = Parameters<StepExecutor>[0]

export type JevLoopEnding =
  | 'done'
  | 'goal-reached'
  | 'not-actionable'
  | 'stuck'
  | 'repeated-done'
  | 'repeated-stuck'
  | 'no-action'
  | 'request-failed'
  | 'error'
  | 'capped'
  | 'aborted'
  | 'blocked'
  | 'no-target'
  | 'ambiguous'
  | 'unverified'
  | 'partly-done'
  | 'refused'
  | 'demo-stopped'
  | 'needs-consent'
  | 'no-field'

export type JevStepRecord = {
  index: number
  decision: DecideResult
  action: ExecutableAction
  targetLabel?: string
  verification: ContextVerification
  events: ObservationEvent[]
  changes: string[]
  tripwires: string[]
  path: 'fast' | 'slow'
  timings: {
    decideMs: number
    valueMs: number
    actMs: number
    settleMs: number
    snapshotMs: number
  }
}

export type JevLoopOutcome = {
  ending: JevLoopEnding
  detail?: {
    blocker?: string
    options?: string[]
    label?: string
    reason?: string
    verb?: FinalVerb
    error?: BackendError
  }
  goal: string
  steps: JevStepRecord[]
  lastInteraction?: LastInteraction
  finalDecision: DecideResult | null
  totalMs: number
}

export type JevLoopParams = {
  taskId: string
  userRequest: string
  userWords?: string
  values?: Record<string, string>
  finalAction?: FinalVerb
  mode?: 'demo'
  plan: string[]
  lastInteraction?: LastInteraction
  executeStep: StepExecutor
  onStep: (step: ExecutionStep) => void
  readRelatedStatus: (target: string) => Promise<string | undefined>
  signal: AbortSignal
  startIteration?: number
  rescued?: boolean
  onCheckpoint?: (task: TaskState) => void
}

type HistoryEntry = { action: BuiAction; fingerprint?: string }

function logJevStart(userRequest: string) {
  console.log('%c▶ JEV LOOP START', BADGE_STYLE, '%c' + userRequest, DIM_STYLE)
}

function logJevStep(record: JevStepRecord) {
  console.log(`%cJEV step ${record.index} (${record.path})`, BADGE_STYLE, record)
}

function logJevEnd(outcome: JevLoopOutcome) {
  const decideMs = outcome.steps.reduce((sum, step) => sum + step.timings.decideMs, 0)
  console.log('%c■ JEV LOOP END', BADGE_STYLE, `%c${outcome.ending}`, DIM_STYLE, {
    steps: outcome.steps.length,
    totalMs: outcome.totalMs,
    decideMs,
    finalDecision: outcome.finalDecision,
    outcome,
  })
}

function toRef(target: string): string {
  return /^\d+$/.test(target) ? `#${target}` : target
}

function labelFor(target: string): string {
  const label = describeRefTarget(toRef(target))
  return label.length > MAX_LABEL_CHARS ? `${label.slice(0, MAX_LABEL_CHARS)}…` : label
}

function uncappedSnapshot(): { snapshot: ContextSnapshot; ms: number } {
  const startedAt = performance.now()
  const snapshot = buildContextSnapshot({ capLeaves: false })
  return { snapshot, ms: performance.now() - startedAt }
}

async function buildAction(
  decision: DecideResult,
  userRequest: string,
  userWords: string | undefined,
  values: Record<string, string> | undefined,
): Promise<BackendResult<ExecutableAction | null>> {
  const built = (action: ExecutableAction | null) => ({ ok: true as const, data: action })
  switch (decision.action) {
    case 'point':
    case 'scroll':
    case 'click':
      return built(decision.target ? { type: decision.action, target: decision.target } : null)
    case 'fill': {
      if (!decision.target) return built(null)
      const field = describeFieldForValue(toRef(decision.target))
      const value = await generateFieldContent({
        goal: userRequest,
        userWords,
        fieldLabel: field.label,
        placeholder: field.placeholder,
        fieldKind: field.kind,
        values,
      })
      if (!value.ok) return value
      return built(value.data ? { type: 'fill', target: decision.target, value: value.data } : null)
    }
    case 'search': {
      const query = await generateFieldContent({
        goal: userRequest,
        userWords,
        fieldLabel: 'search query',
        values,
      })
      if (!query.ok) return query
      return built(query.data ? { type: 'search', query: query.data } : null)
    }
    case 'done':
      return built(null)
  }
}

function elementAtScreenshotPoint(located: LocateResult): HTMLElement | null {
  const x = located.x * (window.innerWidth / located.width)
  const y = located.y * (window.innerHeight / located.height)
  const hit = document
    .elementsFromPoint(x, y)
    .find((element) => element instanceof HTMLElement && element.id !== DOCK_HOST_ID)
  if (!(hit instanceof HTMLElement)) return null
  const actionable = hit.closest(ACTIONABLE_SELECTOR)
  return actionable instanceof HTMLElement ? actionable : hit
}

function isTextField(target: string): boolean {
  const element = resolveByRef(toRef(target))
  return !!element && (element.matches(FILLABLE_SELECTOR) || element.isContentEditable)
}

function lastStepConfirmed(steps: JevStepRecord[]): boolean {
  const last = steps.at(-1)
  if (!last) return true
  if (last.verification.targetFound === false) return false
  if (last.action.type === 'fill' && last.verification.fieldValueConfirmed === false) return false
  const fillsConfirmed = steps.every(
    (step) => step.action.type !== 'fill' || step.verification.fieldValueConfirmed !== false,
  )
  return fillsConfirmed && (last.changes.length > 0 || last.tripwires.length > 0)
}

function ambiguousOptions(decision: DecideResult): string[] | null {
  if ((decision.multipleItems ?? 0) >= MULTIPLE_ITEMS_CONFIDENCE) return null
  if (decision.stage === 'fields') return null
  const ranking = (decision.targetRanking ?? []).filter((choice) => choice.id !== NO_TARGET)
  const top = ranking[0]
  const second = ranking[1]
  if (!top || !second) return null
  if (top.label.split(' ')[0] !== second.label.split(' ')[0]) return null
  const margin = top.probability - second.probability
  if (top.probability >= AMBIGUOUS_TOP_PROBABILITY && margin >= AMBIGUOUS_MARGIN) return null
  return [top.label, second.label]
}

function trackTickedItem(ticked: Set<string>, ref: string, tripwires: string[]) {
  const flip = tripwires.find((line) => line.startsWith('acted element checked:'))
  if (!flip) return
  if (flip.endsWith('→ true')) ticked.add(ref)
  else ticked.delete(ref)
}

function isRepeat(action: ExecutableAction, fingerprint: string | undefined, prior: HistoryEntry) {
  if (isSameAction(action, prior.action)) return true
  if (!fingerprint || fingerprint !== prior.fingerprint || action.type !== prior.action.type) {
    return false
  }
  if (action.type === 'fill' && prior.action.type === 'fill')
    return action.value === prior.action.value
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

function repeatedOutcome(
  action: ExecutableAction,
  lastInteraction: LastInteraction,
  readRelatedStatus: JevLoopParams['readRelatedStatus'],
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

export async function runJevContinuationLoop(params: JevLoopParams): Promise<JevLoopOutcome> {
  const { taskId, userRequest, executeStep, onStep, readRelatedStatus, signal } = params
  const plan = params.plan
  const startedAt = performance.now()
  let lastInteraction: LastInteraction | undefined = params.lastInteraction
  let finalDecision: DecideResult | null = null
  let previousSnapshot: ContextSnapshot | null = null
  let focusRefs: string[] = []
  const history: HistoryEntry[] = []
  if (params.lastInteraction) history.push({ action: params.lastInteraction.action })
  const steps: JevStepRecord[] = []
  let consecutiveFailures = 0
  let retriedForField = false
  let recoveryAttempts = 0
  let visionUses = 0
  let pendingVision: DecideResult | null = null

  async function visionStep(reason: string): Promise<boolean> {
    if (visionUses >= MAX_VISION_USES || signal.aborted) return false
    visionUses += 1
    const located = await requestLocate(
      userRequest,
      params.userWords,
      steps.map((step) => describeJevStep(step)),
    )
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
    console.warn(`[jev] vision (${reason}): ${located.action ?? 'click'} "${label}"`, {
      ref,
      located,
    })
    pendingVision = {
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
    return true
  }
  const tickedItems = new Set<string>()
  const allowedFinalAction = confirmFinalAction(params.finalAction, params.userWords)
  if (params.finalAction && !allowedFinalAction) {
    console.warn('[jev] final action permission dropped: the user asked to draft, not to finish', {
      finalAction: params.finalAction,
      userWords: params.userWords,
    })
  }

  function end(ending: JevLoopEnding, detail?: JevLoopOutcome['detail']): JevLoopOutcome {
    const outcome: JevLoopOutcome = {
      ending,
      detail,
      goal: userRequest,
      steps,
      lastInteraction,
      finalDecision,
      totalMs: Math.round(performance.now() - startedAt),
    }
    logJevEnd(outcome)
    jevLive.end(ending)
    trace(
      'end',
      [
        `ending: ${ending}`,
        detail ? `detail: ${JSON.stringify(detail)}` : '',
        `steps taken: ${steps.length}, total ${outcome.totalMs} ms`,
        ...steps.map((step, index) => `  ${index + 1}. ${describeJevStep(step)}`),
      ]
        .filter(Boolean)
        .join('\n'),
    )
    return outcome
  }

  function trace(event: string, text: string) {
    traceJev(taskId, event, text)
    if (event.startsWith('recovery') || event === 'vision' || event === 'field retry') {
      jevLive.note(`${event}: ${text.split('.')[0]}`)
    }
  }

  logJevStart(userRequest)
  jevLive.start(taskId, userRequest, params.userWords ?? '')
  trace(
    'start',
    [
      `user's words: ${JSON.stringify(params.userWords ?? '')}`,
      `goal: ${userRequest}`,
      `values: ${JSON.stringify(params.values ?? {})}`,
      `finalAction: ${params.finalAction ?? '(none)'}${allowedFinalAction !== params.finalAction ? ' (dropped: user asked to draft)' : ''}`,
      `mode: ${params.mode ?? 'do'}`,
      `start at step ${params.startIteration ?? 0}${params.rescued ? ', resumed after a discovery rescue' : ''}`,
      `page: ${document.title} (${window.location.href})`,
    ].join('\n'),
  )

  async function recover(reason: string): Promise<boolean> {
    if (recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) return false
    recoveryAttempts += 1
    if (recoveryAttempts === 2) {
      window.scrollBy({ top: Math.round(window.innerHeight * 0.8), behavior: 'smooth' })
    }
    console.warn(`[jev] recovery ${recoveryAttempts}: ${reason}`)
    trace(
      `recovery ${recoveryAttempts}`,
      `${reason}. ${recoveryAttempts === 2 ? 'Scrolled down 80% and waiting' : 'Waiting for the page to settle'}, then deciding again.`,
    )
    await waitForSettle(window.location.href)
    return !signal.aborted
  }

  for (let iteration = params.startIteration ?? 0; iteration < MAX_ITERATIONS; iteration++) {
    if (signal.aborted) return end('aborted')

    const decideStartedAt = performance.now()
    const context = getBrowserContext()
    const fromVision = pendingVision !== null
    const decided: BackendResult<DecideResult> = pendingVision
      ? { ok: true, data: pendingVision }
      : await requestNextAction(
          context,
          userRequest,
          plan,
          lastInteraction,
          focusRefs,
          params.userWords,
          Array.from(tickedItems),
          taskId,
        )
    pendingVision = null
    const decideMs = Math.round(performance.now() - decideStartedAt)
    if (signal.aborted) return end('aborted')
    if (!decided.ok) return end('request-failed', { error: decided.error })
    const decision = decided.data
    finalDecision = decision
    jevLive.decided(decision)
    if (
      decision.blocker &&
      STOPPING_BLOCKERS.has(decision.blocker) &&
      (decision.blockerConfidence ?? 0) >= BLOCKER_CONFIDENCE
    ) {
      return end('blocked', { blocker: decision.blocker })
    }
    if (decision.isActionable < MIN_ACTIONABLE_CONFIDENCE) return end('not-actionable')
    if (
      !fromVision &&
      decision.action !== 'done' &&
      (decision.candidateCount ?? THIN_PAGE_CANDIDATES) < THIN_PAGE_CANDIDATES &&
      (await visionStep('almost nothing on the page to choose from'))
    ) {
      continue
    }

    const goalScore = decision.goalDone ?? decision.goalProbability
    if (
      decision.action === 'done' ||
      (goalScore >= GOAL_PROBABILITY_THRESHOLD && !isConfidentNewStep(decision, history))
    ) {
      if (!lastStepConfirmed(steps)) return end('unverified')
      if (goalScore < GOAL_PROBABILITY_THRESHOLD) return end('partly-done')
      return end(decision.action === 'done' ? 'done' : 'goal-reached')
    }
    if (decision.stuckProbability >= STUCK_PROBABILITY_THRESHOLD) {
      if (await recover('stuck score high')) continue
      if (await visionStep('stuck after recovery')) continue
      return end('stuck')
    }
    if (decision.lastStepOk !== undefined && decision.lastStepOk >= 0) {
      consecutiveFailures =
        decision.lastStepOk < FAILED_STEP_CONFIDENCE ? consecutiveFailures + 1 : 0
      if (consecutiveFailures >= 2) {
        console.warn('[jev] two low last step verdicts in a row (log only)', {
          lastStepOk: decision.lastStepOk,
        })
      }
    }
    if (decision.target === NO_TARGET) return end('no-target')
    const options = decision.target ? ambiguousOptions(decision) : null
    if (options) return end('ambiguous', { options })

    if (decision.action === 'fill' && decision.target && !isTextField(decision.target)) {
      if (!retriedForField) {
        retriedForField = true
        trace(
          'field retry',
          `Jev chose to type into ${decision.target}, which is not a text field. Waiting for the page to settle and deciding again.`,
        )
        console.warn(
          '[jev] fill target is not a text field, waiting and looking again',
          decision.target,
        )
        await waitForSettle(window.location.href)
        continue
      }
      if (await visionStep('no text field to type into')) continue
      return end('no-field')
    }

    const valueStartedAt = performance.now()
    const built = await buildAction(decision, userRequest, params.userWords, params.values)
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
      const goalLooksDone = goalScore >= REPEAT_DONE_GOAL && lastStepConfirmed(steps)
      if (succeeded && goalLooksDone) return end('repeated-done')
      if (await recover('repeated a step that did not work')) continue
      if (await visionStep('repeating after recovery')) continue
      return end('repeated-stuck')
    }

    const targetLabel = target ? labelFor(target) : undefined
    const actedElement = target ? resolveByRef(toRef(target)) : null
    const verdict = checkAction(action, actedElement)
    jevLive.acting({
      index: iteration,
      action: action.type,
      targetLabel,
      value:
        action.type === 'fill' ? action.value : action.type === 'search' ? action.query : undefined,
      fromVision,
      gate:
        verdict.kind === 'final'
          ? `${verdict.verb}${verdict.verb === allowedFinalAction && params.mode !== 'demo' ? ' allowed' : ' stopped'}`
          : verdict.kind,
    })
    trace(
      'action',
      [
        `${fromVision ? 'from vision: ' : ''}${JSON.stringify(action)}`,
        `target: ${target ?? '(none)'} ${targetLabel ? JSON.stringify(targetLabel) : ''}${actedElement ? '' : target ? ' (element not found on the page)' : ''}`,
        `safety gate: ${verdict.kind}${verdict.kind === 'final' ? ` (${verdict.verb}, allowed: ${verdict.verb === allowedFinalAction && params.mode !== 'demo' ? 'yes' : 'no'})` : ''}${verdict.kind === 'blocked' ? ` (${verdict.reason})` : ''}`,
      ].join('\n'),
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

    const task: TaskState = {
      taskId,
      userRequest,
      plan,
      lastInteraction,
      iterationCount: iteration,
      updatedAt: Date.now(),
      status: 'active',
      hostname: window.location.hostname,
      userWords: params.userWords,
      values: params.values,
      finalAction: params.finalAction,
      mode: params.mode,
      pendingAction: action,
      resumeAnyHost: action.type === 'search',
      rescued: params.rescued,
    }
    params.onCheckpoint?.(task)

    const before = uncappedSnapshot()
    let snapshotMs = before.ms
    const lateChanges: ContextChange[] = previousSnapshot
      ? diffContextSnapshots(previousSnapshot, before.snapshot)
      : []
    const wiresBefore = readTripwires(actedElement)

    const actStartedAt = performance.now()
    let result: Awaited<ReturnType<StepExecutor>>
    try {
      result = await executeStep(action, task)
    } catch (error) {
      console.error('[jev] executeStep threw', error)
      return end(signal.aborted ? 'aborted' : 'error')
    }
    const actMs = Math.round(performance.now() - actStartedAt)
    if (signal.aborted) return end('aborted')

    let after = uncappedSnapshot()
    snapshotMs += after.ms
    let changes = diffContextSnapshots(before.snapshot, after.snapshot)
    let tripwires = diffTripwires(wiresBefore, readTripwires(actedElement))
    let settleMs = result.settle?.waitedMs ?? 0
    let path: JevStepRecord['path'] = 'fast'

    if (changes.length === 0) {
      path = 'slow'
      const extra = await waitForSettle(window.location.href)
      settleMs += extra.waitedMs
      if (signal.aborted) return end('aborted')
      after = uncappedSnapshot()
      snapshotMs += after.ms
      changes = diffContextSnapshots(before.snapshot, after.snapshot)
      tripwires = diffTripwires(wiresBefore, readTripwires(actedElement))
      if (changes.length === 0 && tripwires.length > 0) {
        console.warn('[jev] detector miss', {
          site: window.location.hostname,
          action,
          targetLabel,
          tripwires,
        })
      }
    }

    const changeLines = [
      ...formatChangesForModel(changes),
      ...formatChangesForModel(lateChanges).map((line) => LATE_CHANGE_PREFIX + line),
    ]
    const { verification, events } = result
    const record: JevStepRecord = {
      index: iteration,
      decision,
      action,
      targetLabel,
      verification,
      events,
      changes: changeLines,
      tripwires,
      path,
      timings: { decideMs, valueMs, actMs, settleMs, snapshotMs: Math.round(snapshotMs) },
    }
    steps.push(record)
    logJevStep(record)
    jevLive.result(changeLines, tripwires, path, actMs)
    trace(
      'result',
      [
        `verification: ${JSON.stringify(verification)}`,
        `events: ${JSON.stringify(events)}`,
        `path: ${path} · decide ${decideMs} ms · value ${valueMs} ms · act ${actMs} ms · settle ${settleMs} ms · snapshots ${Math.round(snapshotMs)} ms`,
        `what changed on the page (${changeLines.length}):`,
        ...(changeLines.length > 0 ? changeLines.map((line) => `  - ${line}`) : ['  (nothing)']),
        `tripwires (${tripwires.length}):`,
        ...(tripwires.length > 0 ? tripwires.map((line) => `  - ${line}`) : ['  (nothing)']),
      ].join('\n'),
    )
    onStep({ kind: 'action', action, verification, events })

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
    previousSnapshot = after.snapshot
    focusRefs = findFocusRefs(changes)
  }

  return end(signal.aborted ? 'aborted' : 'capped')
}
