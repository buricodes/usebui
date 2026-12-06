import { isFinished } from '@/execution/fast/taskCards'
import type { TaskCard } from '@/execution/fast/taskCards'
import type { AgentStepStatus } from '@/types/api/models.generated'

export type TrailState = 'done' | 'now' | 'next'

export type TrailItem = { text: string; state: TrailState }

const PLAN_STATES: Record<AgentStepStatus, TrailState> = {
  completed: 'done',
  in_progress: 'now',
  pending: 'next',
}

export function trailItems(card: TaskCard): TrailItem[] {
  const running = !isFinished(card)
  if (card.plan?.length) {
    return card.plan.map((step) => {
      const state = PLAN_STATES[step.status]
      return { text: step.step, state: !running && state === 'now' ? 'done' : state }
    })
  }
  const steps = card.trail ?? (card.step ? [card.step] : [])
  return steps.map((text, index) => ({
    text,
    state: running && index === steps.length - 1 ? 'now' : 'done',
  }))
}
