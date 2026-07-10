const BUI_PREFIX = /^(?:hey\s+)?bui,?\s*/i

const POINT_PATTERNS = [
  /^point(?:\s+(?:me\s+)?to)?\s+(.+)$/i,
  /^where\s+(?:is|are|'s)\s+(?:the\s+)?(.+)$/i,
  /^where\s+can\s+i\s+find\s+(?:the\s+)?(.+)$/i,
  /^(?:i\s+)?(?:can'?t|cannot|can\s+not)\s+find\s+(?:the\s+)?(.+)$/i,
  /^find\s+(?:me\s+)?(?:the\s+)?(.+)$/i,
  /^can\s+you\s+find\s+(?:me\s+)?(?:the\s+)?(.+)$/i,
  /^show\s+me\s+(?:where\s+)?(?:the\s+)?(.+)$/i,
  /^locate\s+(?:the\s+)?(.+)$/i,
  /^how\s+do\s+i\s+find\s+(?:the\s+)?(.+)$/i,
  /^do\s+you\s+know\s+where\s+(?:the\s+)?(.+)$/i,
]

function stripTrailingPunctuation(text: string): string {
  return text.replace(/[.?!]+$/, '').trim()
}

export function parsePointCommand(message: string): string | null {
  const withoutPrefix = message.trim().replace(BUI_PREFIX, '')

  for (const pattern of POINT_PATTERNS) {
    const target = withoutPrefix.match(pattern)?.[1]
    if (target) return stripTrailingPunctuation(target)
  }

  return null
}
