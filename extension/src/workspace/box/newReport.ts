import type { TaskCard } from '@/execution/fast/taskCards'

function reported(card: TaskCard): boolean {
  return card.background && card.activity === 'done' && !!card.summary
}

export function newReport(before: TaskCard[], after: TaskCard[]): TaskCard | null {
  const wasRunning = new Set(before.filter((card) => !reported(card)).map((card) => card.taskId))
  return after.find((card) => reported(card) && wasRunning.has(card.taskId)) ?? null
}
