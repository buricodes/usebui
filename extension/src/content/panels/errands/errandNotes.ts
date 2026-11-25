import type { TaskCard } from '@/execution/fast/taskCards'
import { truncate } from '@/lib/text'
import { shortGoal } from '@/workspace/box/panelTitle'

const FOUND_CHARS = 90
const STEP_CHARS = 60

function stepOf(card: TaskCard): string {
  if (card.activity === 'waiting') return 'needs a yes'
  return card.step || 'getting started'
}

export function glanceNoteText(cards: TaskCard[]): string {
  return cards.map((card) => `${shortGoal(card.goal)}: ${stepOf(card)}`).join('\n')
}

export function peekNoteText(card: TaskCard): string {
  const lines = [
    card.page?.host ? `on ${card.page.host}` : '',
    card.noted ? `found: ${truncate(card.noted, FOUND_CHARS)}` : '',
    `now: ${truncate(stepOf(card), STEP_CHARS)}`,
  ]
  return lines.filter(Boolean).join('\n')
}
