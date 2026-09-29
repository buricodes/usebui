import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'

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

export type FieldValueQuestion = {
  goal: string
  userWords?: string
  fieldLabel: string
  placeholder?: string
  fieldKind?: string
  values?: Record<string, string>
}

export async function generateFieldContent(
  question: FieldValueQuestion,
): Promise<BackendResult<string>> {
  const request: GenerateContentMessageRequest = {
    type: BUI_GENERATE_CONTENT_MESSAGE,
    ...question,
  }
  const result = await requestFromBackground<string>(request)
  if (!result.ok) return result
  const value = typeof result.data === 'string' ? result.data.trim() : ''
  return { ok: true, data: value && !looksLikeConfusedReply(value) ? value : '' }
}
