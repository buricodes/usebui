export function stripTrailingPunctuation(text: string): string {
  return text.replace(/[.?!]+$/, '').trim()
}
