import { useEffect, useRef } from 'react'

import { createStepExecutor } from '@/execution/stepExecutor'
import { followUpFor } from '@/hooks/conversation/taskFollowUp'
import type { TaskFollowUp } from '@/types/api/models.generated'
import type { ActionHandlers } from '@/execution/stepExecutor'
import { runJevContinuationLoop } from '@/execution/jevContinuationLoop'
import { jevLive } from '@/execution/jevLive'
import { describeTaskForMemory, toTaskOutcome, workedOnThisPage } from '@/execution/jevSummary'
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
import type { DoingTask } from '@/session/doingTask'
import { describeRecordRoute } from '@/hooks/useDiscovery'
import type { DiscoveryStart } from '@/hooks/useDiscovery'
import { lookupFollowUp } from '@/hooks/conversation/lookup'
import { runEveryStep } from '@/hooks/conversation/taskSteps'
import { researchQuietly } from '@/hooks/conversation/quietResearch'
import { learnFromTask } from '@/execution/siteRecipeLearning'
import type { StepExecutor } from '@/execution/stepTypes'
import { loadSiteRecipes, recipesToSend } from '@/session/siteRecipes'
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
  | 'laterSteps'
  | 'notes'
> & {
  goal: string
  userWords: string
  memoryReady?: Promise<void>
  fromFollowUp?: boolean
}

const RESUME_WINDOW_MS = 20_000

const RESCUE_ENDINGS = new Set<JevLoopEnding>(['stuck', 'capped'])

type DoingLoopDeps = {
  actions: ActionHandlers
  readRelatedStatus: (target: string) => Promise<string | undefined>
  applyNarration: (narrated: NarratedMessage | null) => void
  startDiscovery: (goal: string, synonyms: string[], start?: DiscoveryStart) => void
  answerAfterTask: (followUp: TaskFollowUp, userWords: string) => void
  onThinkingChange?: (thinking: boolean) => void
  onResearchingChange?: (researching: boolean) => void
}

function shouldRescue(run: DoingRun, outcome: JevLoopOutcome, aborted: boolean): boolean {
  if (aborted || run.rescued || run.mode === 'demo') return false
  const last = outcome.finalDecision
  if (last?.source === 'navigator') return last.elsewhere === true
  return RESCUE_ENDINGS.has(outcome.ending) && !workedOnThisPage(outcome)
}

function samePage(url: string): boolean {
  const target = new URL(url, location.href)
  const here = new URL(location.href)
  target.hash = ''
  here.hash = ''
  return target.href === here.href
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

function rescueCheckpoint(
  run: DoingRun,
  lastInteraction: LastInteraction | undefined,
  url: string,
) {
  return buildCheckpoint({
    taskId: run.taskId,
    userRequest: run.goal,
    lastInteraction,
    iterationCount: 0,
    hostname: new URL(url, location.href).hostname,
    userWords: run.userWords,
    values: run.values,
    finalAction: run.finalAction,
    mode: run.mode,
    answerAfter: run.answerAfter,
    rescued: true,
    laterSteps: run.laterSteps,
    notes: run.notes,
  })
}

type RescueReply = {
  isCurrent: () => boolean
  ask: (followUp: TaskFollowUp, userWords: string) => void
  say: (narrated: NarratedMessage) => void
}

function answerFromLookup(run: DoingRun, update: DiscoveryUpdate, reply: RescueReply) {
  const found = update.status === 'found' ? update.result : undefined
  if (found?.recordAt !== undefined && !run.answerAfter) {
    reply.say({ speech: describeRecordRoute(found, found.recordAt) })
    return
  }
  const question = run.answerAfter ?? (run.userWords || run.goal)
  void lookupFollowUp(question, update, run.answerAfter === undefined).then((followUp) => {
    if (reply.isCurrent()) reply.ask(followUp, run.userWords)
  })
}

type JevDeps = Pick<DoingLoopDeps, 'applyNarration' | 'readRelatedStatus'> & {
  executeStep: StepExecutor
}

async function runJev(run: DoingRun, signal: AbortSignal, deps: JevDeps): Promise<JevLoopOutcome> {
  const { goal, ...loopFields } = run
  const host = location.hostname
  const recipes = recipesToSend(await loadSiteRecipes(host))
  const outcome = await runJevContinuationLoop({
    ...loopFields,
    recipes,
    userRequest: goal,
    executeStep: deps.executeStep,
    onStep: (step) => deps.applyNarration(narrateJevStep(step)),
    onCheckpoint: (task) => void saveDoingTask(task),
    readRelatedStatus: deps.readRelatedStatus,
    signal,
  })
  void learnFromTask(host, run.taskId, outcome)
  return outcome
}

function resumedRun(task: DoingTask, lastInteraction: LastInteraction | undefined): DoingRun {
  return {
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
    laterSteps: task.laterSteps,
    notes: task.notes,
  }
}

export function useDoingLoop({
  actions,
  readRelatedStatus,
  applyNarration,
  startDiscovery,
  answerAfterTask,
  onThinkingChange,
  onResearchingChange,
}: DoingLoopDeps) {
  const controllerRef = useRef<AbortController | null>(null)
  const executeStep = createStepExecutor(actions)
  const jevDeps = { executeStep, applyNarration, readRelatedStatus }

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

  async function runQuiet(run: DoingRun, signal: AbortSignal) {
    onResearchingChange?.(true)
    const followUp = await researchQuietly(run, signal).finally(() => onResearchingChange?.(false))
    if (followUp && !signal.aborted) answerAfterTask(followUp, run.userWords)
  }

  async function runLoop(start: DoingRun, signal: AbortSignal) {
    if (start.mode === 'quiet') return runQuiet(start, signal)
    const runOne = (step: DoingRun) => runJev(step, signal, jevDeps)
    const { run, outcome } = await runEveryStep(start, runOne, signal)
    void clearDoingTask()
    if (outcome.detail?.error) showErrorNotice(outcome.detail.error)

    const rescue = shouldRescue(run, outcome, signal.aborted)
    const followUp = signal.aborted || rescue ? undefined : followUpFor(run, outcome)
    const ending = rescue ? narrateJevRescue() : followUp ? null : narrateJevEnding(outcome)
    announceEnding(run.taskId, ending, followUp)
    await rememberTask(run, outcome, ending?.speech ?? '')

    if (rescue)
      rescueWithDiscovery({ ...run, notes: outcome.notes }, outcome.lastInteraction, signal)
    if (followUp) await askFollowUp(followUp, run.userWords, signal)
  }

  function announceEnding(taskId: string, ending: NarratedMessage | null, followUp?: TaskFollowUp) {
    applyNarration(ending)
    traceJev(taskId, 'bui said', ending?.speech ?? '(nothing)')
    if (followUp) traceJev(taskId, 'answer after', followUp.question)
    jevLive.spoken(taskId, ending?.speech ?? '')
  }

  async function askFollowUp(followUp: TaskFollowUp, userWords: string, signal: AbortSignal) {
    await waitForSettle(window.location.href)
    if (!signal.aborted) answerAfterTask(followUp, userWords)
  }

  function rescueWithDiscovery(
    run: DoingRun,
    lastInteraction: LastInteraction | undefined,
    signal: AbortSignal,
  ) {
    traceJev(run.taskId, 'rescue', `Starting Deep Discovery for: ${run.goal}`)
    const onSettled = (update: DiscoveryUpdate) => {
      traceJev(
        run.taskId,
        'rescue result',
        `status: ${update.status}${update.result ? `, page: ${update.result.title} (${update.result.url})` : ''}`,
      )
      const isCurrent = () => !signal.aborted && controllerRef.current?.signal === signal
      if (!isCurrent()) return
      const found = update.status === 'found' ? update.result : undefined
      if (!found || found.recordAt !== undefined) {
        answerFromLookup(run, update, { isCurrent, ask: answerAfterTask, say: applyNarration })
        return
      }
      if (samePage(found.url)) {
        void runSafely({ ...run, lastInteraction, startIteration: 0, rescued: true }, signal)
        return
      }
      const checkpoint = rescueCheckpoint(run, lastInteraction, found.url)
      void saveDoingTask(checkpoint).then(() => location.assign(found.url))
    }
    startDiscovery(run.goal, [], { onSettled, quiet: true })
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
      start(resumedRun(task, lastInteraction))
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { start, abort }
}
