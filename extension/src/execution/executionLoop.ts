import { pushDebugLogs } from '@/lib/debugLog'
import { observeOutcome } from '@/observation'
import type { ObservationEvent } from '@/observation'
import { resolveBuiAction } from '@/ai/resolveBuiAction'
import type { BuiAction, LastInteraction } from '@/ai/resolveBuiAction'
import type { TaskState, TaskStatus } from '@/session/taskState'
import type { ContextVerification } from '@/types/browserContext'

const MAX_ITERATIONS = 8

export type StepExecutor = (
  action: Exclude<BuiAction, { type: 'reply' }>,
  task: TaskState,
) => Promise<{ message: string; verification: ContextVerification; events: ObservationEvent[] }>

export type ExecutionStep =
  | { kind: 'action'; action: BuiAction; message: string; verification: ContextVerification }
  | { kind: 'reply'; action: Extract<BuiAction, { type: 'reply' }> }
  | { kind: 'capped' }
  | { kind: 'stuck'; action: BuiAction }
  | { kind: 'already-done'; action: BuiAction }
  | { kind: 'error' }

export type ExecutionSeed = {
  taskId: string
  lastInteraction: LastInteraction | undefined
  plan: string[]
  iterationCount: number
}

function isTerminalAction(action: BuiAction): action is Extract<BuiAction, { type: 'reply' }> {
  return action.type === 'reply'
}

function isSameAction(a: BuiAction, b: BuiAction): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export async function runExecutionLoop(
  userRequest: string,
  seed: ExecutionSeed,
  executeStep: StepExecutor,
  onStep: (step: ExecutionStep) => void,
  onPersist: (task: TaskState) => Promise<void>,
  onTerminal: (status: TaskStatus) => Promise<void>,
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

    if (lastInteraction && isSameAction(action, lastInteraction.action)) {
      const previousOutcome = observeOutcome(
        lastInteraction.action,
        lastInteraction.verification,
        lastInteraction.events,
      )
      onStep({ kind: previousOutcome.succeeded ? 'already-done' : 'stuck', action })
      await onTerminal(previousOutcome.succeeded ? 'completed' : 'stuck')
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
    }
    await onPersist(task)

    try {
      const { message, verification, events } = await executeStep(action, task)
      pushDebugLogs([
        `[verify] ${JSON.stringify(verification)}`,
        `[events] ${JSON.stringify(events)}`,
      ])
      onStep({ kind: 'action', action, message, verification })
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
