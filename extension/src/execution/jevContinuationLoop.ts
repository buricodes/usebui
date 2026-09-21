import { observeOutcome } from '@/observation'
import { getBrowserContext } from '@/browser/context'
import { describeRefTarget } from '@/browser/context/domTree'
import { generateFieldContent, requestNextAction } from '@/services/decide'
import type { DecideResult } from '@/services/decide'
import type { BuiAction } from '@/ai/buiAction'
import type { LastInteraction } from '@/session/lastInteraction'
import type { TaskState } from '@/session/taskState'

import { actionTarget, isSameAction, MAX_ITERATIONS } from './executionLoop'
import type { ExecutionStep, StepExecutor } from './executionLoop'

const GOAL_PROBABILITY_THRESHOLD = 0.85
const STUCK_PROBABILITY_THRESHOLD = 0.85
const MIN_ACTIONABLE_CONFIDENCE = 0.5

const BADGE_STYLE =
  'background:#7c3aed;color:#fff;padding:1px 6px;border-radius:3px;font-weight:bold'
const DIM_STYLE = 'color:#9333ea;font-weight:normal'

function logJevStart(userRequest: string) {
  console.log('%c▶ JEV LOOP START', BADGE_STYLE, '%c' + userRequest, DIM_STYLE)
}

function logJevStep(iteration: number, decision: DecideResult | null) {
  console.log(`%cJEV step ${iteration}`, BADGE_STYLE, decision)
}

function logJevEnd(reason: string, detail?: unknown) {
  console.log('%c■ JEV LOOP END', BADGE_STYLE, `%c${reason}`, DIM_STYLE, detail ?? '')
}

type ExecutableAction = Parameters<StepExecutor>[0]

export type JevLoopParams = {
  taskId: string
  userRequest: string
  plan: string[]
  lastInteraction?: LastInteraction
  executeStep: StepExecutor
  onStep: (step: ExecutionStep) => void
  readRelatedStatus: (target: string) => Promise<string | undefined>
  signal: AbortSignal
}

async function buildAction(
  decision: DecideResult,
  userRequest: string,
): Promise<ExecutableAction | null> {
  switch (decision.action) {
    case 'point':
    case 'scroll':
    case 'click':
      return decision.target ? { type: decision.action, target: decision.target } : null
    case 'autofill':
      return { type: 'autofill' }
    case 'fill': {
      if (!decision.target) return null
      const fieldLabel = describeRefTarget(decision.target)
      const value = await generateFieldContent(userRequest, fieldLabel)
      if (!value) return null
      return { type: 'fill', target: decision.target, value }
    }
    case 'search': {
      const query = await generateFieldContent(userRequest, 'search query')
      if (!query) return null
      return { type: 'search', query }
    }
    case 'done':
      return null
  }
}

export async function runJevContinuationLoop(params: JevLoopParams): Promise<void> {
  const { taskId, userRequest, executeStep, onStep, readRelatedStatus, signal } = params
  const plan = params.plan
  let lastInteraction: LastInteraction | undefined = params.lastInteraction
  const actionHistory: BuiAction[] = []
  if (params.lastInteraction) actionHistory.push(params.lastInteraction.action)

  logJevStart(userRequest)

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    if (signal.aborted) return logJevEnd('aborted (new turn started)')

    const context = getBrowserContext()
    const decision = await requestNextAction(context, userRequest, plan, lastInteraction)
    logJevStep(iteration, decision)
    if (signal.aborted) return logJevEnd('aborted (new turn started)')

    if (!decision) return logJevEnd('no decision returned — request failed')
    if (decision.isActionable < MIN_ACTIONABLE_CONFIDENCE) {
      return logJevEnd('no longer actionable', { isActionable: decision.isActionable })
    }
    if (decision.action === 'done') return logJevEnd('model says done')
    if (decision.goalProbability >= GOAL_PROBABILITY_THRESHOLD) {
      return logJevEnd('goal probability threshold reached', {
        goalProbability: decision.goalProbability,
      })
    }
    if (decision.stuckProbability >= STUCK_PROBABILITY_THRESHOLD) {
      if (lastInteraction) {
        onStep({
          kind: 'stuck',
          action: lastInteraction.action,
          verification: lastInteraction.verification,
          events: lastInteraction.events,
        })
      } else {
        onStep({ kind: 'nothing-to-do' })
      }
      return logJevEnd('stuck probability threshold reached', {
        stuckProbability: decision.stuckProbability,
      })
    }

    const action = await buildAction(decision, userRequest)
    if (signal.aborted) return logJevEnd('aborted (new turn started)')
    if (!action) return logJevEnd('could not build a real action from the decision', decision)

    if (lastInteraction && actionHistory.some((prior) => isSameAction(action, prior))) {
      const outcome = observeOutcome(
        lastInteraction.action,
        lastInteraction.verification,
        lastInteraction.events,
      )
      let succeeded = outcome.succeeded
      if (succeeded && outcome.confidence === 'weak') {
        const target = actionTarget(action)
        const statusText = target ? await readRelatedStatus(target) : undefined
        if (statusText) succeeded = false
      }
      onStep({
        kind: succeeded ? 'already-done' : 'stuck',
        action,
        verification: lastInteraction.verification,
        events: lastInteraction.events,
      })
      return logJevEnd(
        succeeded ? 'repeated action, treated as already done' : 'repeated action, stuck',
      )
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
    }

    try {
      const { verification, events } = await executeStep(action, task)
      if (signal.aborted) return logJevEnd('aborted (new turn started)')
      onStep({ kind: 'action', action, verification, events })
      lastInteraction = { userRequest, action, verification, events }
      actionHistory.push(action)
    } catch (error) {
      if (!signal.aborted) {
        onStep({ kind: 'error' })
        logJevEnd('executeStep threw', error)
      }
      return
    }
  }

  if (!signal.aborted) {
    onStep({ kind: 'capped' })
    logJevEnd(`hit MAX_ITERATIONS (${MAX_ITERATIONS})`)
  }
}
