import { matchFirstCapture } from './commandMatcher'

const CLICK_PATTERNS = [
  /^click(?:\s+on)?\s+(?:the\s+)?(.+)$/i,
  /^press\s+(?:the\s+)?(.+)$/i,
  /^tap\s+(?:the\s+)?(.+)$/i,
]

export function parseClickCommand(message: string): string | null {
  return matchFirstCapture(message, CLICK_PATTERNS)
}
