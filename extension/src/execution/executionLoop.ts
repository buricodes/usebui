import { pushDebugLogs } from '@/lib/debugLog'
import { observeOutcome } from '@/observation'
import type { ObservationEvent } from '@/observation'
import { resolveBuiAction } from '@/ai/resolveBuiAction'
import type { BuiAction, LastInteraction, TeachStep } from '@/ai/resolveBuiAction'
import type { AgentName } from '@/session/agentJob'
import type { TaskState, TaskStatus } from '@/session/taskState'
import type { ContextVerification } from '@/types/browserContext'

export const MAX_ITERATIONS = 8

export type StepExecutor = (
  action: Exclude<BuiAction, { type: 'reply' } | { type: 'teach' } | { type: 'background_task' }>,
  task: TaskState,
) => Promise<{ verification: ContextVerification; events: ObservationEvent[] }>

export type ExecutionStep =
  | {
      kind: 'action'
      action: BuiAction
      verification: ContextVerification
      events: ObservationEvent[]
    }
  | { kind: 'reply'; action: Extract<BuiAction, { type: 'reply' }> }
  | { kind: 'capped' }
  | {
      kind: 'stuck'
      action: BuiAction
      verification: ContextVerification
      events: ObservationEvent[]
    }
  | {
      kind: 'already-done'
      action: BuiAction
      verification: ContextVerification
      events: ObservationEvent[]
    }
  | { kind: 'error' }
  | { kind: 'nothing-to-do' }

export type ExecutionSeed = {
  taskId: string
  lastInteraction: LastInteraction | undefined
  plan: string[]
  iterationCount: number
}

function isTerminalAction(action: BuiAction): action is Extract<BuiAction, { type: 'reply' }> {
  return action.type === 'reply'
}

function isTeachAction(action: BuiAction): action is Extract<BuiAction, { type: 'teach' }> {
  return action.type === 'teach'
}

function isBackgroundTaskAction(
  action: BuiAction,
): action is Extract<BuiAction, { type: 'background_task' }> {
  return action.type === 'background_task'
}

export function isSameAction(a: BuiAction, b: BuiAction): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function actionTarget(action: BuiAction): string | undefined {
  switch (action.type) {
    case 'point':
    case 'scroll':
    case 'click':
    case 'fill':
      return action.target
    default:
      return undefined
  }
}

export async function runExecutionLoop(
  userRequest: string,
  seed: ExecutionSeed,
  executeStep: StepExecutor,
  onStep: (step: ExecutionStep) => void,
  onTeach: (steps: TeachStep[], closing?: string) => void,
  onBackgroundTask: (agentName: AgentName, jobId: number, taskType: string) => void,
  onPersist: (task: TaskState) => Promise<void>,
  onTerminal: (status: TaskStatus) => Promise<void>,
  readRelatedStatus: (target: string) => Promise<string | undefined>,
): Promise<void> {
  let lastInteraction = seed.lastInteraction
  let plan = seed.plan

  for (let iteration = seed.iterationCount; iteration < MAX_ITERATIONS; iteration++) {
    if (lastInteraction) {
      pushDebugLogs([`[session] previous interaction: ${JSON.stringify(lastInteraction)}`])
    }

    const resolved = await resolveBuiAction(userRequest, lastInteraction, plan)
    const { action } = resolved
    if (resolved.plan) plan = resolved.plan
    pushDebugLogs([`[action] ${JSON.stringify(action)}`])

    if (isTerminalAction(action)) {
      onStep({ kind: 'reply', action })
      await onTerminal('completed')
      return
    }

    if (isTeachAction(action)) {
      onTeach(action.steps, action.closing)
      await onTerminal('completed')
      return
    }

    if (isBackgroundTaskAction(action)) {
      onBackgroundTask(action.agentName, action.jobId, action.taskType)
      await onTerminal('completed')
      return
    }

    if (lastInteraction && isSameAction(action, lastInteraction.action)) {
      const previousOutcome = observeOutcome(
        lastInteraction.action,
        lastInteraction.verification,
        lastInteraction.events,
      )
      let succeeded = previousOutcome.succeeded
      pushDebugLogs([`[repeat] confidence: ${previousOutcome.confidence}, succeeded: ${succeeded}`])

      if (succeeded && previousOutcome.confidence === 'weak') {
        const target = actionTarget(action)
        const statusText = target ? await readRelatedStatus(target) : undefined
        pushDebugLogs([
          `[repeat] readRelatedStatus("${target}") -> ${statusText ?? '(none found)'}`,
        ])
        if (statusText) succeeded = false
      }

      onStep({
        kind: succeeded ? 'already-done' : 'stuck',
        action,
        verification: lastInteraction.verification,
        events: lastInteraction.events,
      })
      await onTerminal(succeeded ? 'completed' : 'stuck')
      return
    }

    const speculativeInteraction: LastInteraction = {
      userRequest,
      action,
      verification: {
        urlChanged: true,
        titleChanged: false,
        focusedElementChanged: false,
        dialogsChanged: false,
        contextChanged: true,
      },
      events: [],
    }

    const task: TaskState = {
      taskId: seed.taskId,
      userRequest,
      plan,
      lastInteraction: speculativeInteraction,
      iterationCount: iteration,
      updatedAt: Date.now(),
      status: 'active',
      hostname: window.location.hostname,
    }
    await onPersist(task)

    try {
      const { verification, events } = await executeStep(action, task)
      pushDebugLogs([
        `[verify] ${JSON.stringify(verification)}`,
        `[events] ${JSON.stringify(events)}`,
      ])
      onStep({ kind: 'action', action, verification, events })
      lastInteraction = { userRequest, action, verification, events }
    } catch {
      onStep({ kind: 'error' })
      await onTerminal('error')
      return
    }
  }

  onStep({ kind: 'capped' })
  await onTerminal('completed')
}
