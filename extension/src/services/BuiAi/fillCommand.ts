import { stripTrailingPunctuation } from '@/lib/utils'

import { stripBuiPrefix } from './buiPrefix'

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

export function parseFillCommand(message: string): FillMatch | null {
  const withoutPrefix = stripBuiPrefix(message)

  for (const pattern of TARGET_FIRST_PATTERNS) {
    const match = withoutPrefix.match(pattern)
    if (match?.[1] && match[2]) {
      return {
        target: stripTrailingPunctuation(match[1]),
        value: stripTrailingPunctuation(match[2]),
      }
    }
  }

  for (const pattern of VALUE_FIRST_PATTERNS) {
    const match = withoutPrefix.match(pattern)
    if (match?.[1] && match[2]) {
      return {
        target: stripTrailingPunctuation(match[2]),
        value: stripTrailingPunctuation(match[1]),
      }
    }
  }

  return null
}
