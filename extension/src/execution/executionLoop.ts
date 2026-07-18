import { pushDebugLogs } from '@/lib/debugLog'
import { observeOutcome } from '@/observation'
import { resolveBuiAction } from '@/ai/resolveBuiAction'
import type { BuiAction, LastInteraction } from '@/ai/resolveBuiAction'
import type { ContextVerification } from '@/types/browserContext'

const MAX_ITERATIONS = 5

export type StepExecutor = (
  action: Exclude<BuiAction, { type: 'reply' }>,
) => Promise<{ message: string; verification: ContextVerification }>

export type ExecutionStep =
  | { kind: 'action'; action: BuiAction; message: string; verification: ContextVerification }
  | { kind: 'reply'; action: Extract<BuiAction, { type: 'reply' }> }
  | { kind: 'capped' }
  | { kind: 'stuck'; action: BuiAction }
  | { kind: 'already-done'; action: BuiAction }
  | { kind: 'error' }

function isTerminalAction(action: BuiAction): action is Extract<BuiAction, { type: 'reply' }> {
  return action.type === 'reply'
}

function isSameAction(a: BuiAction, b: BuiAction): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export async function runExecutionLoop(
  userRequest: string,
  initialLastInteraction: LastInteraction | undefined,
  executeStep: StepExecutor,
  onStep: (step: ExecutionStep) => void,
): Promise<void> {
  let lastInteraction = initialLastInteraction

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    if (lastInteraction) {
      pushDebugLogs([`[session] previous interaction: ${JSON.stringify(lastInteraction)}`])
    }

    const action = await resolveBuiAction(userRequest, lastInteraction)
    pushDebugLogs([`[action] ${JSON.stringify(action)}`])

    if (isTerminalAction(action)) {
      onStep({ kind: 'reply', action })
      return
    }

    if (lastInteraction && isSameAction(action, lastInteraction.action)) {
      const previousOutcome = observeOutcome(lastInteraction.action, lastInteraction.verification)
      onStep({ kind: previousOutcome.succeeded ? 'already-done' : 'stuck', action })
      return
    }

    try {
      const { message, verification } = await executeStep(action)
      pushDebugLogs([`[verify] ${JSON.stringify(verification)}`])
      onStep({ kind: 'action', action, message, verification })
      lastInteraction = { userRequest, action, verification }
    } catch {
      onStep({ kind: 'error' })
      return
    }
  }

  onStep({ kind: 'capped' })
}
