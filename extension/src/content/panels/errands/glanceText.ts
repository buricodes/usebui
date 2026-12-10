import type { TaskCard } from '@/execution/fast/taskCards'
import { truncate } from '@/lib/text'
import type { AgentPlanStep } from '@/types/api/models.generated'

const STAGE_CHARS = 36

export function needsAnswer(card: TaskCard): boolean {
  return card.background && card.activity === 'waiting'
}

export function elapsedText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function planPosition(plan: AgentPlanStep[] | undefined): string {
  if (!plan?.length) return ''
  const current = plan.findIndex((step) => step.status === 'in_progress')
  const done = plan.filter((step) => step.status === 'completed').length
  const at = current === -1 ? done : current + 1
  return at > 0 ? `${at}/${plan.length}` : ''
}

function stageOf(card: TaskCard, now: number): string {
  const step = card.step.replace(/\s+/g, ' ').trim()
  return step ? truncate(step, STAGE_CHARS) : elapsedText(now - card.startedAt)
}

export function glanceState(card: TaskCard, now: number): string {
  if (card.activity === 'waiting')
    return card.question?.choices?.length ? 'needs a yes' : 'needs you'
  return [stageOf(card, now), planPosition(card.plan)].filter(Boolean).join(' · ')
}
