import { getBuiResponse } from './buiResponder'
import { parseClickCommand } from './clickCommand'
import { parsePointCommand } from './pointCommand'
import { parseScrollCommand } from './scrollCommand'

export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'reply'; text: string }

export async function resolveLocalAction(message: string): Promise<BuiAction> {
  const clickTarget = parseClickCommand(message)
  if (clickTarget) return { type: 'click', target: clickTarget }

  const scrollTarget = parseScrollCommand(message)
  if (scrollTarget) return { type: 'scroll', target: scrollTarget }

  const pointTarget = parsePointCommand(message)
  if (pointTarget) return { type: 'point', target: pointTarget }

  return { type: 'reply', text: getBuiResponse(message) }
}
