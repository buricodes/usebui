import { matchFirstCapture } from './commandMatcher'

const SCROLL_PATTERNS = [
  /^scroll\s+(?:down\s+|up\s+)?to\s+(?:the\s+)?(.+)$/i,
  /^go\s+to\s+(?:the\s+)?(.+)$/i,
  /^take\s+me\s+to\s+(?:the\s+)?(.+)$/i,
]

export function parseScrollCommand(message: string): string | null {
  return matchFirstCapture(message, SCROLL_PATTERNS)
}
