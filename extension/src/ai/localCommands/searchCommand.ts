import { matchFirstCapture } from './commandMatcher'

const SEARCH_PATTERNS = [
  /^search(?:\s+the\s+web)?\s+for\s+(.+)$/i,
  /^search\s+(.+)$/i,
  /^google\s+(.+)$/i,
  /^look\s+up\s+(.+)$/i,
]

export function parseSearchCommand(message: string): string | null {
  return matchFirstCapture(message, SEARCH_PATTERNS)
}
