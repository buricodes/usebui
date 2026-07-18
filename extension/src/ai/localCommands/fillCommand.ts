import { stripTrailingPunctuation } from '@/lib/utils'

import { matchTwoCaptures } from './commandMatcher'

export type FillMatch = { target: string; value: string }

const TARGET_FIRST_PATTERNS = [
  /^fill(?:\s+in)?\s+(?:the\s+)?(.+?)\s+with\s+(.+)$/i,
  /^set\s+(?:the\s+)?(.+?)\s+to\s+(.+)$/i,
]

const VALUE_FIRST_PATTERNS = [
  /^type\s+(.+?)\s+(?:in|into)\s+(?:the\s+)?(.+)$/i,
  /^enter\s+(.+?)\s+(?:in|into)\s+(?:the\s+)?(.+)$/i,
  /^put\s+(.+?)\s+(?:in|into)\s+(?:the\s+)?(.+)$/i,
]

function toFillMatch(target: string, value: string): FillMatch {
  return { target: stripTrailingPunctuation(target), value: stripTrailingPunctuation(value) }
}

export function parseFillCommand(message: string): FillMatch | null {
  return (
    matchTwoCaptures(message, TARGET_FIRST_PATTERNS, (target, value) =>
      toFillMatch(target, value),
    ) ??
    matchTwoCaptures(message, VALUE_FIRST_PATTERNS, (value, target) => toFillMatch(target, value))
  )
}
