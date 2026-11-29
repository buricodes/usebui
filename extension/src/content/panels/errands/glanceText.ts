import type { TaskCard } from '@/execution/fast/taskCards'

export function needsAnswer(card: TaskCard): boolean {
  return card.background && card.activity === 'waiting'
}

export function elapsedText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function glanceState(card: TaskCard, now: number): string {
  if (card.activity === 'waiting')
    return card.question?.choices?.length ? 'needs a yes' : 'needs you'
  return elapsedText(now - card.startedAt)
}
