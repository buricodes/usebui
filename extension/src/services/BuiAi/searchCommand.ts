import { stripTrailingPunctuation } from '@/lib/utils'

import { stripBuiPrefix } from './buiPrefix'

const SEARCH_PATTERNS = [
  /^search(?:\s+the\s+web)?\s+for\s+(.+)$/i,
  /^search\s+(.+)$/i,
  /^google\s+(.+)$/i,
  /^look\s+up\s+(.+)$/i,
]

export function parseSearchCommand(message: string): string | null {
  const withoutPrefix = stripBuiPrefix(message)

  for (const pattern of SEARCH_PATTERNS) {
    const query = withoutPrefix.match(pattern)?.[1]
    if (query) return stripTrailingPunctuation(query)
  }

  return null
}
