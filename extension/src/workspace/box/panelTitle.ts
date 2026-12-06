import { truncate } from '@/lib/text'

import type { PanelPart } from '../parts/panelPart'

const TITLE_CHARS = 64
const BRIEF_TAIL =
  /\s+(for the user|so the user|for you|from the user's|on the user's|as an? (table|list|panel|chart|summary))\b.*$/i
const BRIEF_START = /^(lay out|put together|make|build|write|create|show)\s+(a\s+|an\s+|the\s+)?/i

function fromParts(parts: PanelPart[]): string | undefined {
  for (const part of parts) {
    if (part.kind === 'heading' && part.text.trim()) return part.text
    if (part.kind === 'table' && part.caption?.trim()) return part.caption
    if (part.kind === 'chart' && part.title.trim()) return part.title
  }
  return undefined
}

function fromGoal(goal: string): string {
  const head = goal.split(':')[0] ?? goal
  const short = head.replace(BRIEF_TAIL, '').replace(BRIEF_START, '').trim()
  const named = short.charAt(0).toUpperCase() + short.slice(1)
  return named || goal
}

export function panelTitle(parts: PanelPart[], goal: string): string {
  return truncate(fromParts(parts) ?? fromGoal(goal), TITLE_CHARS)
}

export function shortGoal(goal: string): string {
  return truncate(fromGoal(goal), TITLE_CHARS)
}
