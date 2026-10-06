import { useEffect, useRef } from 'react'

import { createStepExecutor } from '@/execution/stepExecutor'
import type { ActionHandlers } from '@/execution/stepExecutor'
import { runJevContinuationLoop } from '@/execution/jevContinuationLoop'
import { jevLive } from '@/execution/jevLive'
import { describeTaskForMemory, filledAField, toTaskOutcome } from '@/execution/jevSummary'
import type { JevLoopEnding, JevLoopOutcome, JevLoopParams } from '@/execution/jevTypes'
import { MAX_ITERATIONS } from '@/execution/stepTypes'
import { TASK_MEMORY_WAIT_MS } from '@/const/voice'
import { showErrorNotice } from '@/lib/errorNotice'
import { wait } from '@/lib/timing'
import { narrateJevCrash, narrateJevEnding, narrateJevRescue, narrateJevStep } from '@/narration'
import type { NarratedMessage } from '@/narration'
import { oneOf } from '@/narration/oneOf'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { clearDoingTask, loadDoingTask, saveDoingTask } from '@/services/tasks/taskClient'
import { traceJev } from '@/services/trace/traceClient'
import { recordTaskOutcome } from '@/session/conversationMemory'
import { pageLoadedInteraction } from '@/session/lastInteraction'
import type { LastInteraction } from '@/session/lastInteraction'
import { buildCheckpoint } from '@/session/doingTask'
import type { DiscoveryUpdate } from '@/types/discovery'
import { waitForSettle } from '@/verification/waitForSettle'

export type DoingRun = Pick<
  JevLoopParams,
  | 'taskId'
  | 'values'
  | 'finalAction'
  | 'mode'
  | 'answerAfter'
  | 'lastInteraction'
  | 'startIteration'
  | 'rescued'
> & {
  goal: string
  userWords: string
  memoryReady?: Promise<void>
  fromFollowUp?: boolean
}

const RESUME_WINDOW_MS = 20_000

const RESCUE_ENDINGS = new Set<JevLoopEnding>(['stuck', 'capped'])

const EXPLAIN_ENDINGS = new Set<JevLoopEnding>(['partly-done', 'unverified', 'value-lost'])

const EXPLAIN_QUESTION =
  'say in a sentence or two what got done and what is still not done, and why, if the page shows a reason'

const ANSWER_ENDINGS = new Set<JevLoopEnding>([
  'done',
  'goal-reached',
  'repeated-done',
  'left-for-user',
  'partly-done',
  'unverified',
])

type DoingLoopDeps = {
  actions: ActionHandlers
  readRelatedStatus: (target: string) => Promise<string | undefined>
  applyNarration: (narrated: NarratedMessage | null) => void
  startDiscovery: (
    goal: string,
    synonyms: string[],
    onSettled?: (update: DiscoveryUpdate) => void,
  ) => void
  answerAfterTask: (question: string, userWords: string) => void
  onThinkingChange?: (thinking: boolean) => void
}

function shouldRescue(run: DoingRun, outcome: JevLoopOutcome, aborted: boolean): boolean {
  return (
    !aborted &&
    !run.rescued &&
    run.mode !== 'demo' &&
    RESCUE_ENDINGS.has(outcome.ending) &&
    !filledAField(outcome)
  )
}

async function rememberTask(run: DoingRun, outcome: JevLoopOutcome, spoken: string) {
  const task = toTaskOutcome(outcome, spoken)
  if (run.memoryReady) await Promise.race([run.memoryReady, wait(TASK_MEMORY_WAIT_MS)])
  const latest = await loadConversationMemory()
  await saveConversationMemory(
    recordTaskOutcome(
      latest,
      run.userWords,
      describeTaskForMemory(task),
      outcome.ending === 'aborted' ? undefined : task,
    ),
  )
}

function followUpFor(run: DoingRun, ending: JevLoopEnding): string | undefined {
  if (run.fromFollowUp) return undefined
  if (run.answerAfter && ANSWER_ENDINGS.has(ending)) return run.answerAfter
  return EXPLAIN_ENDINGS.has(ending) ? EXPLAIN_QUESTION : undefined
}

export function useDoingLoop({
  actions,
  readRelatedStatus,
  applyNarration,
  startDiscovery,
  answerAfterTask,
  onThinkingChange,
}: DoingLoopDeps) {
  const controllerRef = useRef<AbortController | null>(null)
  const executeStep = createStepExecutor(actions)

  function start(run: DoingRun) {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    void runSafely(run, controller.signal)
  }

  function abort() {
    controllerRef.current?.abort()
  }

  async function runSafely(run: DoingRun, signal: AbortSignal) {
    try {
      await runLoop(run, signal)
    } catch {
      onThinkingChange?.(false)
      applyNarration(narrateJevCrash())
    }
  }

  async function runLoop(run: DoingRun, signal: AbortSignal) {
    const { goal, ...loopFields } = run
    const outcome = await runJevContinuationLoop({
      ...loopFields,
      userRequest: goal,
      executeStep,
      onStep: (step) => applyNarration(narrateJevStep(step)),
      onCheckpoint: (task) => void saveDoingTask(task),
      readRelatedStatus,
      signal,
    })
    void clearDoingTask()
    if (outcome.detail?.error) showErrorNotice(outcome.detail.error)

    const rescue = shouldRescue(run, outcome, signal.aborted)
    const followUp = signal.aborted ? undefined : followUpFor(run, outcome.ending)
    const ending = rescue ? narrateJevRescue() : followUp ? null : narrateJevEnding(outcome)
    announceEnding(run.taskId, ending, followUp)
    await rememberTask(run, outcome, ending?.speech ?? '')

    if (rescue) rescueWithDiscovery(run, outcome.lastInteraction, signal)
    if (followUp) await askFollowUp(followUp, run.userWords, signal)
  }

  function announceEnding(taskId: string, ending: NarratedMessage | null, followUp?: string) {
    applyNarration(ending)
    traceJev(taskId, 'bui said', ending?.speech ?? '(nothing)')
    if (followUp) traceJev(taskId, 'answer after', followUp)
    jevLive.spoken(taskId, ending?.speech ?? '')
  }

  async function askFollowUp(question: string, userWords: string, signal: AbortSignal) {
    await waitForSettle(window.location.href)
    if (!signal.aborted) answerAfterTask(question, userWords)
  }

  function rescueWithDiscovery(
    run: DoingRun,
    lastInteraction: LastInteraction | undefined,
    signal: AbortSignal,
  ) {
    traceJev(run.taskId, 'rescue', `Starting Deep Discovery for: ${run.goal}`)
    startDiscovery(run.goal, [], (update) => {
      traceJev(
        run.taskId,
        'rescue result',
        `status: ${update.status}${update.result ? `, page: ${update.result.title} (${update.result.url})` : ''}`,
      )
      if (signal.aborted || controllerRef.current?.signal !== signal) return
      const found = update.status === 'found' ? update.result : undefined
      if (!found || found.recordAt !== undefined) return
      const next: DoingRun = { ...run, lastInteraction, startIteration: 0, rescued: true }
      if (new URL(found.url, location.href).href === location.href) {
        void runSafely(next, signal)
        return
      }
      const checkpoint = buildCheckpoint({
        taskId: run.taskId,
        userRequest: run.goal,
        lastInteraction,
        iterationCount: 0,
        hostname: new URL(found.url, location.href).hostname,
        userWords: run.userWords,
        values: run.values,
        finalAction: run.finalAction,
        mode: run.mode,
        answerAfter: run.answerAfter,
        rescued: true,
      })
      void saveDoingTask(checkpoint).then(() => location.assign(found.url))
    })
  }

  useEffect(() => {
    onThinkingChange?.(false)
    let cancelled = false

    void loadDoingTask().then(async (task) => {
      if (cancelled || !task || task.status !== 'active') return
      await clearDoingTask()
      if (Date.now() - task.updatedAt > RESUME_WINDOW_MS) return
      if (!task.pendingAction && !task.rescued) return
      const sameSite = task.hostname === window.location.hostname
      const stepsLeft = task.iterationCount + 1 < MAX_ITERATIONS
      if ((!sameSite && !task.resumeAnyHost) || !stepsLeft) return

      const lastInteraction = task.pendingAction
        ? pageLoadedInteraction(task.userRequest, task.pendingAction)
        : task.lastInteraction

      traceJev(
        task.taskId,
        'resume',
        `New page loaded: ${document.title} (${window.location.href}). Pending action: ${JSON.stringify(task.pendingAction ?? null)}. Carrying on from step ${task.iterationCount}.`,
      )
      applyNarration({
        speech: oneOf('Right, picking up where I left off.', "And we're back. Carrying on."),
      })
      await waitForSettle(window.location.href)
      if (cancelled) return
      start({
        taskId: task.taskId,
        goal: task.userRequest,
        userWords: task.userWords ?? '',
        values: task.values,
        finalAction: task.finalAction,
        mode: task.mode,
        answerAfter: task.answerAfter,
        lastInteraction,
        startIteration: task.iterationCount + (task.pendingAction ? 1 : 0),
        rescued: task.rescued,
      })
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { start, abort }
}
