import { getBuiResponse } from './buiResponder'
import { parsePointCommand } from './pointCommand'

export type BuiAction = { type: 'point'; target: string } | { type: 'reply'; text: string }

export async function resolveBuiAction(message: string): Promise<BuiAction> {
  const target = parsePointCommand(message)
  if (target) return { type: 'point', target }
  return { type: 'reply', text: getBuiResponse(message) }
}
