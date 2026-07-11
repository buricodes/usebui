import { stripTrailingPunctuation } from '@/lib/utils'

import { stripBuiPrefix } from './buiPrefix'

const SCROLL_PATTERNS = [
  /^scroll\s+(?:down\s+|up\s+)?to\s+(?:the\s+)?(.+)$/i,
  /^go\s+to\s+(?:the\s+)?(.+)$/i,
  /^take\s+me\s+to\s+(?:the\s+)?(.+)$/i,
]

export function parseScrollCommand(message: string): string | null {
  const withoutPrefix = stripBuiPrefix(message)

  for (const pattern of SCROLL_PATTERNS) {
    const target = withoutPrefix.match(pattern)?.[1]
    if (target) return stripTrailingPunctuation(target)
  }

  return null
}
