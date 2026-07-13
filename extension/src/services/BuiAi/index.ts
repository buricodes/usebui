import { isAutofillCommand } from './autofillCommand'
import { getBuiResponse } from './buiResponder'
import { parseClickCommand } from './clickCommand'
import { parseFillCommand } from './fillCommand'
import { parsePointCommand } from './pointCommand'
import { parseScrollCommand } from './scrollCommand'
import { parseSearchCommand } from './searchCommand'

export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'fill'; target: string; value: string }
  | { type: 'autofill' }
  | { type: 'search'; query: string }
  | { type: 'reply'; text: string }

export async function resolveLocalAction(message: string): Promise<BuiAction> {
  const clickTarget = parseClickCommand(message)
  if (clickTarget) return { type: 'click', target: clickTarget }

  if (isAutofillCommand(message)) return { type: 'autofill' }

  const fillMatch = parseFillCommand(message)
  if (fillMatch) return { type: 'fill', target: fillMatch.target, value: fillMatch.value }

  const searchQuery = parseSearchCommand(message)
  if (searchQuery) return { type: 'search', query: searchQuery }

  const scrollTarget = parseScrollCommand(message)
  if (scrollTarget) return { type: 'scroll', target: scrollTarget }

  const pointTarget = parsePointCommand(message)
  if (pointTarget) return { type: 'point', target: pointTarget }

  return { type: 'reply', text: getBuiResponse(message) }
}
