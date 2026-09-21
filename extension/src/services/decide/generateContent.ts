import { BUI_GENERATE_CONTENT_MESSAGE } from './protocol'
import type { GenerateContentMessageRequest } from './protocol'

const CONFUSED_REPLY_PATTERNS = [
  /^i (need|don't|can't|cannot|couldn't|wasn't|am not sure)/i,
  /^(sorry|unfortunately|could you|can you|please (share|provide))/i,
  /\bpage snapshot\b/i,
]

function looksLikeConfusedReply(value: string): boolean {
  if (value.length > 240) return true
  return CONFUSED_REPLY_PATTERNS.some((pattern) => pattern.test(value))
}

export async function generateFieldContent(goal: string, fieldLabel: string): Promise<string> {
  const request: GenerateContentMessageRequest = {
    type: BUI_GENERATE_CONTENT_MESSAGE,
    goal,
    fieldLabel,
  }
  const result = await chrome.runtime.sendMessage(request)
  const value = typeof result === 'string' ? result.trim() : ''
  return value && !looksLikeConfusedReply(value) ? value : ''
}
