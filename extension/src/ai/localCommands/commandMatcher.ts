import { stripTrailingPunctuation } from '@/lib/utils'

import { stripBuiPrefix } from './buiPrefix'

export function matchFirstCapture(message: string, patterns: RegExp[]): string | null {
  const withoutPrefix = stripBuiPrefix(message)

  for (const pattern of patterns) {
    const target = withoutPrefix.match(pattern)?.[1]
    if (target) return stripTrailingPunctuation(target)
  }

  return null
}

export function matchesAnyPattern(message: string, patterns: RegExp[]): boolean {
  const withoutPrefix = stripBuiPrefix(message)
  return patterns.some((pattern) => pattern.test(withoutPrefix))
}

export function matchTwoCaptures<T>(
  message: string,
  patterns: RegExp[],
  toResult: (first: string, second: string) => T,
): T | null {
  const withoutPrefix = stripBuiPrefix(message)

  for (const pattern of patterns) {
    const match = withoutPrefix.match(pattern)
    if (match?.[1] && match[2]) return toResult(match[1], match[2])
  }

  return null
}
