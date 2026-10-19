import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'
import type { FormValue, SliderRange } from '@/types/api/models.generated'

import { BUI_GENERATE_CONTENT_MESSAGE } from './protocol'
import type { GenerateContentMessageRequest } from './protocol'

const CONFUSED_REPLY_PATTERNS = [
  /^i (need|don't|can't|cannot|couldn't|wasn't|am not sure)/i,
  /^(sorry|unfortunately|could you|can you|please (share|provide))/i,
  /\bpage snapshot\b/i,
]

const MULTI_LINE_KINDS = new Set(['textarea', 'contenteditable'])
const MAX_SINGLE_LINE_CHARS = 240

export function looksLikeConfusedReply(value: string, fieldKind?: string): boolean {
  const multiLine = fieldKind !== undefined && MULTI_LINE_KINDS.has(fieldKind)
  if (!multiLine && value.length > MAX_SINGLE_LINE_CHARS) return true
  return CONFUSED_REPLY_PATTERNS.some((pattern) => pattern.test(value))
}

type FieldValueQuestion = {
  goal: string
  userWords?: string
  fieldLabel: string
  placeholder?: string
  fieldKind?: string
  values?: Record<string, string>
  options?: string[]
  range?: SliderRange
  formValues?: FormValue[]
  progress?: string[]
}

export async function generateFieldContent(
  question: FieldValueQuestion,
): Promise<BackendResult<string>> {
  const request: GenerateContentMessageRequest = {
    type: BUI_GENERATE_CONTENT_MESSAGE,
    ...question,
  }
  const result = await requestFromBackground(request)
  if (!result.ok) return result
  const value = typeof result.data === 'string' ? result.data.trim() : ''
  return {
    ok: true,
    data: value && !looksLikeConfusedReply(value, question.fieldKind) ? value : '',
  }
}
