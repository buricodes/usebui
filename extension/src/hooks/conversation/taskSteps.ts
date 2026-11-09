import type { JevLoopEnding, JevLoopOutcome } from '@/execution/jevTypes'
import { requestTaskSteps } from '@/services/decide'
import { traceJev } from '@/services/trace/traceClient'

import type { DoingRun } from './useDoingLoop'

const STEP_FINISHED = new Set<JevLoopEnding>([
  'done',
  'goal-reached',
  'repeated-done',
  'partly-done',
])

function isFreshRun(run: DoingRun): boolean {
  return !run.laterSteps && !run.startIteration && !run.rescued && run.mode !== 'demo'
}

export async function withSteps(run: DoingRun): Promise<DoingRun> {
  if (!isFreshRun(run)) return run
  const planned = await requestTaskSteps({
    goal: run.goal,
    userWords: run.userWords || undefined,
    values: run.values,
  })
  const [first, ...rest] = planned.ok ? planned.data : []
  if (!first || rest.length === 0) return { ...run, laterSteps: [] }
  traceJev(run.taskId, 'steps', [first, ...rest].map((step, i) => `${i + 1}. ${step}`).join(' | '))
  return { ...run, goal: first, laterSteps: rest }
}

export function nextStep(run: DoingRun, outcome: JevLoopOutcome): DoingRun | null {
  const [next, ...rest] = run.laterSteps ?? []
  if (!next || !STEP_FINISHED.has(outcome.ending)) return null
  return {
    ...run,
    goal: next,
    laterSteps: rest,
    startIteration: 0,
    lastInteraction: outcome.lastInteraction,
    notes: { memory: outcome.notes.memory, path: outcome.notes.path },
  }
}

export async function runEveryStep(
  start: DoingRun,
  runOne: (run: DoingRun) => Promise<JevLoopOutcome>,
  signal: AbortSignal,
): Promise<{ run: DoingRun; outcome: JevLoopOutcome }> {
  let run = await withSteps(start)
  let outcome = await runOne(run)
  const done = [...outcome.steps]
  for (let next = nextStep(run, outcome); next && !signal.aborted; next = nextStep(run, outcome)) {
    traceJev(run.taskId, 'next step', next.goal)
    run = next
    outcome = await runOne(run)
    done.push(...outcome.steps)
  }
  return { run, outcome: { ...outcome, steps: done } }
}
