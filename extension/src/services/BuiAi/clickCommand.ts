import { stripTrailingPunctuation } from '@/lib/utils'

import { stripBuiPrefix } from './buiPrefix'

const CLICK_PATTERNS = [
  /^click(?:\s+on)?\s+(?:the\s+)?(.+)$/i,
  /^press\s+(?:the\s+)?(.+)$/i,
  /^tap\s+(?:the\s+)?(.+)$/i,
]

export function parseClickCommand(message: string): string | null {
  const withoutPrefix = stripBuiPrefix(message)

  for (const pattern of CLICK_PATTERNS) {
    const target = withoutPrefix.match(pattern)?.[1]
    if (target) return stripTrailingPunctuation(target)
  }

  return null
}
